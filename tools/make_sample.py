"""Generate only invented values/definitions. No ECU material."""
from pathlib import Path
import struct
p=Path(__file__).resolve().parent.parent/'examples'
x='''<?xml version="1.0"?><XDFFORMAT version="1.60"><XDFHEADER><deftitle>Synthetic demonstration · no ECU compatibility</deftitle><BASEOFFSET offset="0" subtract="0"/><CATEGORY index="0" name="Demo maps"/></XDFHEADER>
<XDFTABLE uniqueid="0x1"><title>Demo surface</title><description>Invented data for UI testing. No tuning recommendation. Function: DEMO. Confidence: synthetic.</description><CATEGORYMEM category="1"/>
<XDFAXIS id="x"><EMBEDDEDDATA mmedaddress="0" mmedelementsizebits="16" mmedtypeflags="2" mmedcolcount="4"/><units>demo rpm</units><MATH equation="X*10"/></XDFAXIS>
<XDFAXIS id="y"><EMBEDDEDDATA mmedaddress="8" mmedelementsizebits="8" mmedcolcount="3"/><units>demo load</units><MATH equation="X"/></XDFAXIS>
<XDFAXIS id="z"><EMBEDDEDDATA mmedaddress="16" mmedelementsizebits="16" mmedtypeflags="3" mmedrowcount="3" mmedcolcount="4"/><units>demo units</units><MATH equation="X*0.5-10"/></XDFAXIS></XDFTABLE>
<XDFTABLE uniqueid="0x2"><title>Demo curve</title><description>Synthetic editable curve.</description><CATEGORYMEM category="1"/><XDFAXIS id="z"><EMBEDDEDDATA mmedaddress="48" mmedelementsizebits="8" mmedcolcount="8"/><MATH equation="X/4"/></XDFAXIS></XDFTABLE>
<XDFFLAG uniqueid="0x3"><title>Demo switch</title><description>Mask 0x04; adjacent bits must remain unchanged.</description><CATEGORYMEM category="1"/><EMBEDDEDDATA mmedaddress="60" mmedelementsizebits="8"/><mask>0x04</mask></XDFFLAG>
<XDFCONSTANT uniqueid="0x4"><title>Demo scalar</title><CATEGORYMEM category="1"/><EMBEDDEDDATA mmedaddress="62" mmedelementsizebits="16" mmedtypeflags="2"/><units>demo factor</units><MATH equation="X/64"/></XDFCONSTANT></XDFFORMAT>'''
b=bytearray(128)
for i in range(4):struct.pack_into('<H',b,i*2,100+i*100)
b[8:11]=bytes([20,40,80])
for i in range(12):struct.pack_into('<h',b,16+i*2,20+i*4)
b[48:56]=bytes([4,8,16,28,40,52,64,80]);b[60]=0xa1;struct.pack_into('<H',b,62,64)
p.mkdir(exist_ok=True);(p/'demo.xdf').write_text(x);(p/'demo.bin').write_bytes(b)
