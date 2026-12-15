'use strict';
const assert=require('node:assert/strict'),S=require('../web/storage-views.js');
const f={key:'a:z',role:'z',address:10,rows:2,cols:3,bits:16,flags:0,major:0,minor:0};
assert.deepEqual(Array.from({length:6},(_,i)=>S.address(f,i)),[10,12,14,16,18,20]);
assert.deepEqual(Array.from({length:6},(_,i)=>S.address({...f,flags:4},i)),[10,14,18,12,16,20]);
assert.deepEqual(Array.from({length:6},(_,i)=>S.address({...f,major:64,minor:24},i)),[10,13,16,18,21,24]);
assert.throws(()=>S.address(f,6));assert.throws(()=>S.address(f,-1));assert.throws(()=>S.address(f,.5));
const item={id:'a',title:'A',fields:[f,{error:'unsupported'}]},shared={id:'b',title:'B',fields:[{...f,key:'b:x',role:'x',rows:1,cols:1,address:12}]};
assert.equal(S.bytes(item).size,12);assert.deepEqual(S.matches([item,shared],13).map(m=>[m.item.id,m.key,m.index]),[['a','a:z',1],['b','b:x',0]]);
assert.equal(S.matches([item],22).length,0);assert.equal(S.bytes({fields:[{...f,major:64,minor:24}]}).has(12),false);
assert.equal(S.list([{...item,id:'late',fields:[{...f,address:100}]},item])[0].item.id,'a');
assert.equal(S.payload({fields:[{error:'bad'},f]}),f);
console.log('PASS: row/column-major storage addresses, strides, cell bounds, precise byte footprints, shared-field matches and map ordering');

const overlap={fields:[{...f,minor:8}]};
assert.deepEqual(S.matches([overlap],11,true).map(hit=>hit.index),[0,1]);
const pageEnd={address:255,width:2},page=S.page(pageEnd,0);
assert(page<=255&&page+256>256);
assert.equal(S.page({address:260,width:4},page),page);
assert.equal(S.page({address:1,width:4},page),0);
const strided={...f,flags:4,major:64,minor:24};
for(let i=0;i<6;i++){
 const start=S.address(strided,i);
 for(const offset of [0,1])assert.deepEqual(S.matches([{fields:[strided]}],start+offset,true).map(m=>m.index),[i]);
 assert.equal(S.matches([{fields:[strided]}],start+2,true).length,0);
}
console.log('PASS: second-byte lookup, ambiguous overlapping words, gaps and page boundaries');
