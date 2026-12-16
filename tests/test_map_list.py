import unittest
from pathlib import Path

from ocs.core import Definition
from ocs.map_list import review

EXAMPLES = Path(__file__).resolve().parents[1] / 'examples'


class MapListTests(unittest.TestCase):
    def setUp(self):
        self.definition = Definition((EXAMPLES/'demo.xdf').read_bytes())

    def parse(self, text, fmt='csv', size=128):
        return review(text.encode(), fmt, self.definition, size)['entries']

    def test_examples_and_csv_variants(self):
        for fmt, count in [('csv', 3), ('json', 2)]:
            payload = (EXAMPLES/('map-list.' + fmt)).read_bytes()
            result = review(payload, fmt, self.definition, 128)
            self.assertEqual(sum('id' in row for row in result['entries']), count)
            self.assertEqual(result['xdf'], self.definition.sha256)
        raw = '\ufeffName;Fieldvalues.StartAddr;Columns;Rows;Factor\r\n"Σ;""data""";16;4;3;99'
        result = review(raw.encode(), 'csv', self.definition, 128)
        self.assertEqual(result['ignored'], ['Factor'])
        self.assertEqual(result['entries'][0]['name'], 'Σ;"data"')
        self.assertEqual(result['entries'][0]['id'], self.definition.items[0]['id'])
        self.assertIn('id', self.parse('Name\tAddress\tColumns\tRows\nA\t62\t1\t1')[0])

    def test_fail_closed(self):
        for csv in ['Name,Address,Address\nA,1,1', 'Name,Address,Rows\nA,16,3',
                    'Name,Address,Fieldvalues.StartAddr\nA,16,16', 'Name,Address\nA,16,B',
                    'Name,Address\n"unclosed,16', 'Name,Address,Columns,Rows\nA,16,0,1',
                    'Name,Address\n' + 'a,1\n'*10001, 'a'*2097153,
                    *['Name,Address\nA,' + x for x in ('-1', '0x10', '1.6e1', '16.0', '=1+15')]]:
            with self.assertRaises(ValueError):
                self.parse(csv)
        for data in ['{}', '[]', '[{"Name":"A","Address":true}]',
                     '[{"Name":"A","Address":16,"Address":16}]',
                     '[{"Name":"A","Address":16,"axis":{}}]',
                     '[{"Name":"A","Address":16},{"Name":"B"}]']:
            with self.assertRaises(ValueError):
                self.parse(data, 'json')
        with self.assertRaises(ValueError):
            review(b'\xff', 'csv', self.definition, 128)

    def test_only_unique_supported_payloads_link(self):
        self.assertNotIn('id', self.parse('Name,Address,Size\nX,16,4x3')[0])
        header = 'Name,Address,Columns,Rows\n'
        for row in ['X,0,4,1', 'X,16,3,4', 'X,128,1,1']:
            self.assertNotIn('id', self.parse(header+row)[0])
        f = next(f for f in self.definition.items[0]['fields'] if f['role']=='z')
        text = header+'X,16,4,3'
        f['major'] = 512
        self.assertIn('exceeds', self.parse(text)[0]['status'])
        f.update(major=0, disabled=True)
        self.assertNotIn('id', self.parse(text)[0])
        f['disabled'] = False
        self.definition.items.append(self.definition.items[0])
        self.assertIn('Ambiguous', self.parse(text)[0]['status'])

    def test_base_adjusted_file_offsets(self):
        src = (EXAMPLES/'demo.xdf').read_bytes().replace(b'<BASEOFFSET offset="0"', b'<BASEOFFSET offset="2"')
        self.definition = Definition(src)
        rows = self.parse('Name,Address,Columns,Rows\nX,16,4,3\nY,18,4,3')
        self.assertNotIn('id', rows[0])
        self.assertIn('id', rows[1])
