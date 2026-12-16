"""Read a locally registered, published calibration project on explicit request."""
import base64
import hashlib
import json
import re
from pathlib import Path

from .core import Definition, Editor

APP = Path(__file__).resolve().parents[1]
MIB = 1024 * 1024


def config_path():
    # Keep both registration options outside the source tree and portable package.
    portable = APP.parent / 'ocs-project.json'
    return portable if portable.is_file() else Path.home() / '.open-calibration-suite' / 'project.json'


def check(condition, message='Invalid local project manifest. Check the published release.'):
    if not condition:
        raise ValueError(message)


def read(root, relative, limit, digest=None):
    path = (root / relative).resolve(strict=True)
    check(root in path.parents and path.is_file() and 0 < path.stat().st_size <= limit)
    with path.open('rb') as stream:
        data = stream.read(limit + 1)
    check(0 < len(data) <= limit)
    if digest is not None:
        check(hashlib.sha256(data).hexdigest() == digest,
              'Project files do not match their published hashes. Finish syncing and retry.')
    return data


def profile_digest(profile):
    # A new definition may extend editable ranges. Arithmetic, key, size,
    # original binding and checksum destinations need separate revalidation.
    fixed = {key:value for key,value in profile.items()
             if key not in ('revision','mutable','mutable_bit_masks')}
    return hashlib.sha256(json.dumps(fixed,sort_keys=True,separators=(',',':')).encode()).hexdigest()


def match_checksum_profile(original, xdf_sha256):
    """Only disclose a profile for an already opened, exact registered pair."""
    if not config_path().is_file():
        return None
    pair = load_latest((hashlib.sha256(original).hexdigest(), xdf_sha256))
    if pair is None:
        return None
    return {k: pair[k] for k in ('revision', 'sha256', 'profile', 'reviews')}


def load_latest(expected=None):
    registration = config_path()
    check(registration.is_file(), 'No local project registered. See README under Open latest project, or choose an XDF and BIN.')
    try:
        return _load(registration, expected)
    except (OSError, RuntimeError):
        raise ValueError('Project files unavailable. Check your local registration and offline sync.') from None
    except (KeyError, TypeError, AttributeError, UnicodeError, json.JSONDecodeError):
        raise ValueError('Invalid project metadata. Check your local registration and release.') from None


def _load(registration, expected):
    settings = json.loads(read(registration.parent.resolve(), registration.name, 16384))
    check(settings['format'] == 1)
    if expected and settings['target_sha256'] != expected[0]:
        return None
    root = (registration.parent / settings['root']).resolve(strict=True)
    manifest = json.loads(read(root, 'outputs/OCS-SW0003/current.json', 16384))
    rev = manifest['revision']
    check(type(rev) is int and 0 < rev <= 999999)
    names, hashes = manifest['names'], manifest['sha256']
    for key, ext in [('xdf','xdf'), ('bin','bin')]:
        check(re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9 _().+-]{0,235}\.' + ext, names[key], re.I))
    for key in ('xdf','bin','profile','guard','policy'):
        check(re.fullmatch('[0-9a-f]{64}', hashes[key]))
    check(hashes['bin'] == settings['target_sha256'], 'Unexpected original BIN. Check the project registration.')
    if expected and hashes['xdf'] != expected[1]:
        return None
    check(hashes['guard'] == settings['guard_sha256'], 'The published checksum guard requires review.')
    check(hashlib.sha256((APP/'web/checksum.js').read_bytes()).hexdigest() == settings['engine_sha256'],
          'The registered checksum engine has changed. Revalidate the project.')
    release, work = f'outputs/ME75-v{rev}', f'work/v{rev}'
    xdf = read(root, release+'/'+names['xdf'], 32*MIB, hashes['xdf'])
    binary = read(root, 'work/v11/target.bin', 16*MIB, hashes['bin'])
    policy = json.loads(read(root, release+f'/edit-policy-v{rev}.json', 16*MIB, hashes['policy']))
    profile = read(root, work+'/checksum-profile.json', 2*MIB, hashes['profile'])
    # Never execute scripts supplied by a project.
    read(root, work+'/checksum-mask-guard.js', 65536, hashes['guard'])
    spec = json.loads(profile)
    check(profile_digest(spec) == settings['profile_core_sha256'],
          'Checksum profile structure changed. Review the local registration.')
    check(spec['base_sha256'] == hashes['bin'] and spec['size'] == len(binary))
    check(policy['target_sha256'] == hashes['bin'] and policy['xdf_sha256'] == hashes['xdf'])
    definition = Definition(xdf)
    check(len(definition.items) == manifest['definitions'] and len(definition.fields) == manifest['fields'])
    editor = Editor(definition, binary)
    for key, field in definition.fields.items():
        check(not field['disabled'], 'Published project contains disabled fields.')
        editor.read(key)
    reviews = {}
    for record in policy['fields']:
        uid = str(int(record['id'], 0))
        role = record['role']
        check(role in ('scalar','x','y','z'))
        reviews.setdefault(uid, []).append('value' if role == 'scalar' else role)
    encoded = lambda b: base64.b64encode(b).decode('ascii')
    return dict(revision=rev, names={k:names[k] for k in ('xdf','bin')},
                sha256={k:hashes[k] for k in ('xdf','bin','profile')},
                xdf=encoded(xdf), bin=encoded(binary), profile=encoded(profile), reviews=reviews)

