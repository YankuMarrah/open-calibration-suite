"""Read-only map-list cross-reference against the active XDF storage layout."""
import csv
import io
import json
import re
from collections import defaultdict

from .core import address

MAX_BYTES = 2 * 1024 * 1024
MAX_ROWS = 10000
ADDRESSES = ('Address', 'Fieldvalues.StartAddr')


def _unique(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError('Duplicate JSON property')
        result[key] = value
    return result


def _records(text, fmt):
    if fmt == 'json':
        records = json.loads(text, object_pairs_hook=_unique)
        if not isinstance(records, list) or not records or not isinstance(records[0], dict):
            raise ValueError('Expected a JSON array of flat map objects')
        headers = list(records[0])
        for row in records:
            if not isinstance(row, dict) or row.keys() != records[0].keys():
                raise ValueError('Every JSON map must use the same fields')
            if any(type(v) not in (int, str) for v in row.values()):
                raise ValueError('Only text and integer fields are supported')
        return headers, records
    if fmt != 'csv':
        raise ValueError('Select a CSV or JSON map list')
    first = text.split('\n', 1)[0]
    delimiters = [d for d in (';', ',', '\t') if d in first]
    if len(delimiters) != 1:
        raise ValueError('Expected one header delimiter (semicolon, comma or tab)')
    try:
        reader = csv.reader(io.StringIO(text, newline=''), delimiter=delimiters[0], strict=True)
        headers = [v.strip() for v in next(reader, [])]
        if len(headers) > 128:
            raise ValueError("Map list exceeds 128 columns")
        records = []
        for row in reader:
            if not row:
                continue
            if len(row) != len(headers):
                raise ValueError(f'Wrong column count at line {reader.line_num}')
            if len(records) >= MAX_ROWS:
                raise ValueError('Map list exceeds 10,000 entries')
            records.append(dict(zip(headers, row)))
        return headers, records
    except csv.Error as exc:
        raise ValueError('Invalid CSV quoting or field length') from exc


def _decimal(value, field, i):
    if not re.fullmatch(r'[0-9]{1,10}', str(value).strip()):
        raise ValueError(f'Map {i} needs an unsigned decimal {field}')
    return int(value)


def review(payload, fmt, definition, size):
    if not 0 < len(payload) <= MAX_BYTES:
        raise ValueError('Map list must be between 1 byte and 2 MiB')
    text = payload.decode('utf-8-sig')
    if '\x00' in text:
        raise ValueError('Expected UTF-8 text')
    headers, records = _records(text, fmt)
    if not 1 <= len(records) <= MAX_ROWS:
        raise ValueError('Expected 1 to 10,000 maps')
    if (len(headers) > 128 or len({h.casefold() for h in headers}) != len(headers)
            or any(not h or h != h.strip() or len(h) > 100
                   or any(ord(c) < 32 or 0xd800 <= ord(c) <= 0xdfff for c in h)
                   for h in headers)):
        raise ValueError('Invalid, duplicate or excessive map-list columns')
    offsets = [h for h in ADDRESSES if h in headers]
    if 'Name' not in headers or len(offsets) != 1:
        raise ValueError('Require Name and exactly one of Address or Fieldvalues.StartAddr')
    shaped = 'Columns' in headers
    if shaped != ('Rows' in headers):
        raise ValueError('Rows and Columns must be supplied together')
    ignored = [h for h in headers if h not in (*ADDRESSES, 'Name', 'Columns', 'Rows')]
    by_offset = defaultdict(list)
    for item in definition.items:
        for f in item['fields']:
            if f['role'] in ('value', 'z') and not f.get('error'):
                by_offset[f['address']].append((item, f))

    result = []
    for i, row in enumerate(records, 1):
        name = row['Name']
        if (not isinstance(name, str) or not name.strip() or len(name) > 240
                or any(ord(c) < 32 or 0xd800 <= ord(c) <= 0xdfff for c in name)):
            raise ValueError(f'Invalid name at map {i}')
        start = _decimal(row[offsets[0]], 'address', i)
        entry = {'name': name.strip(), 'offset': start}
        if shaped:
            cols, rows = (_decimal(row[k], k, i) for k in ('Columns', 'Rows'))
            if not 1 <= cols * rows <= 65536:
                raise ValueError(f'Invalid dimensions at map {i}')
            entry.update(cols=cols, rows=rows)
        hits = by_offset.get(start, [])
        if start >= size:
            reason = 'Outside BIN'
        elif not hits:
            reason = 'No XDF payload at offset'
        elif not shaped:
            reason = 'Missing Columns and Rows'
        elif len(hits) != 1:
            reason = 'Ambiguous XDF offset'
        else:
            item, f = hits[0]
            if f['disabled'] or min(f['major'], f['minor']) < 0:
                reason = 'Unsupported XDF storage'
            elif (cols, rows) != (f['cols'], f['rows']):
                reason = 'Dimensions differ'
            elif address(f, cols * rows - 1) + f['bits'] // 8 > size:
                reason = 'XDF payload exceeds BIN'
            else:
                reason = 'Offset and shape'
                entry['id'] = item['id']
        entry['status'] = reason
        result.append(entry)
    return {'entries': result, 'ignored': ignored, 'xdf': definition.sha256}
