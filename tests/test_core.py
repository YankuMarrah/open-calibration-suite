import math
import struct
import unittest
from pathlib import Path
from ocs.core import Definition,Editor,affine,address,raw

ROOT=Path(__file__).resolve().parent.parent

def make(attrs='',equation='X',tag='XDFCONSTANT',extra='',base='',bits=16):
    return Definition(f'<XDFFORMAT><XDFHEADER>{base}</XDFHEADER><{tag} uniqueid="1"><EMBEDDEDDATA mmedaddress="2" mmedelementsizebits="{bits}" {attrs}/><MATH equation="{equation}"/>{extra}</{tag}></XDFFORMAT>'.encode())

class CoreTests(unittest.TestCase):
    def test_affine(self):
        for expr,want in [('(X*0.75)-48',(.75,-48)),('X/64',(1/64,0)),('2*(X+3)',(2,6)),('-X',(-1,0))]:self.assertEqual(affine(expr),want)
        for expr in ['X*X','1/X','0*X','__import__("os")','X**2','X^2','X+Y']:
            with self.assertRaises((ValueError,SyntaxError)):affine(expr)
    def test_all_representations(self):
        for bits in (8,16,32,64):
            for flags in (0,1,2,3,0x10000,0x10002):
                if bits==64 and not flags&0x10000 or flags&0x10000 and bits not in (32,64):continue
                definition=make(f'mmedtypeflags="{flags}"',bits=bits);f=next(iter(definition.fields.values()));e=Editor(definition,bytes(32));key=f['key']
                for v in ([1.25,-2.5] if flags&0x10000 else ([1,-2] if flags&1 else [1,2])):
                    e.edit([dict(key=key,index=0,value=v)]);self.assertEqual(raw(e.working,f,0),v);e.undo();self.assertEqual(e.working,bytes(32));e.redo();self.assertEqual(raw(e.working,f,0),v);e.undo()
    def test_mask_preservation(self):
        d=make(tag='XDFFLAG',extra='<mask>0x0400</mask>');b=bytearray(8);b[2:4]=bytes.fromhex('a1a1');e=Editor(d,b);key=next(iter(d.fields));e.edit([dict(key=key,index=0,value=1)]);self.assertEqual(e.working[2:4],bytes.fromhex('a5a1'));e.undo();self.assertEqual(e.working,b)
    def test_atomic_failure(self):
        d=make();e=Editor(d,bytes(8));key=next(iter(d.fields))
        with self.assertRaises(ValueError):e.edit([dict(key=key,index=0,value=2),dict(key=key,index=0,value=999999)])
        self.assertEqual(e.working,bytes(8));self.assertFalse(e.undo_stack)
    def test_conversion_quantization_and_roundtrip(self):
        d=make('mmedtypeflags="3"', 'X*0.5-10');e=Editor(d,bytes(8));key=next(iter(d.fields));e.edit([dict(key=key,index=0,value=2.5)]);self.assertEqual(e.read(key)['raw'],[25]);self.assertEqual(e.read(key)['values'],[2.5]);reopened=Editor(d,e.working);self.assertEqual(reopened.read(key),e.read(key)|{'originals':[2.5]})
    def test_strides_column_major_base(self):
        d=make('mmedtypeflags="4" mmedrowcount="2" mmedcolcount="3" mmedmajorstridebits="48" mmedminorstridebits="16"',base='<BASEOFFSET offset="10" subtract="1"/>');f=next(iter(d.fields.values()));self.assertEqual([address(f,i) for i in range(6)],[-8,-2,4,-6,0,6])
    def test_refusals(self):
        for equation in ['X*X','sin(X)']:
            d=make(equation=equation);e=Editor(d,bytes(8));key=next(iter(d.fields))
            with self.assertRaises(ValueError):e.edit([dict(key=key,index=0,value=1)])
            e.edit([dict(key=key,index=0,value=1,mode='raw')])
        with self.assertRaises(ValueError):Definition(b'<!DOCTYPE foo><XDFFORMAT/>')
        d=make();e=Editor(d,b'\0');key=next(iter(d.fields))
        with self.assertRaises(ValueError):e.read(key)
    def test_linked_axis_and_placeholder(self):
        xml=b'<XDFFORMAT><XDFTABLE uniqueid="1"><XDFAXIS id="x"><EMBEDDEDDATA mmedmajorstridebits="-32"/><indexcount>2</indexcount><embedinfo type="3" linkobjid="2"/></XDFAXIS></XDFTABLE><XDFTABLE uniqueid="2"><XDFAXIS id="z"><EMBEDDEDDATA mmedaddress="4" mmedelementsizebits="8" mmedcolcount="2"/><MATH equation="X*2"/></XDFAXIS></XDFTABLE></XDFFORMAT>'
        d=Definition(xml);e=Editor(d,bytes([99,0,0,0,3,4]));self.assertEqual(e.read('0:x')['values'],[6,8]);e.edit([dict(key='0:x',index=0,value=10)]);self.assertEqual(e.read('1:z')['values'],[10,8]);self.assertEqual(e.working[0],99)
    def test_page_and_unknown_storage_refusal(self):
        xml=b'<XDFFORMAT><PAGE/><XDFCONSTANT uniqueid="1"><EMBEDDEDDATA mmedaddress="0" mmedelementsizebits="8"/></XDFCONSTANT></XDFFORMAT>'
        d=Definition(xml);e=Editor(d,bytes(4))
        with self.assertRaises(ValueError):e.edit([dict(key='1:value',index=0,value=2)])
        d=make('mmedpage="1"');e=Editor(d,bytes(8))
        with self.assertRaises(ValueError):e.edit([dict(key=next(iter(d.fields)),index=0,value=2)])
    def test_sample_storage_and_preservation(self):
        d=Definition((ROOT/'examples/demo.xdf').read_bytes());b=(ROOT/'examples/demo.bin').read_bytes();e=Editor(d,b)
        for key,f in d.fields.items():
            for i,v in enumerate(e.read(key)['values']):e.edit([dict(key=key,index=i,value=v)])
        self.assertFalse(e.receipt()['changes'])
        for key,f in d.fields.items():
            v=e.read(key)['values'][0] if f['mask'] else e.read(key)['raw'][0];e.edit([dict(key=key,index=0,value=1-v if f['mask'] else v+1,mode='raw')]);self.assertTrue(e.receipt()['changes']);e.undo();self.assertEqual(e.working,b)

if __name__=='__main__':unittest.main()
