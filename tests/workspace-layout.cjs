'use strict';
const assert=require('node:assert/strict'),L=require('../web/workspace-layout.js');
const d={sha256:'test-sha',items:[{id:'p1',fields:[{key:'p1:z'}]}]},p={item:d.items[0],rect:{x:10,y:20,width:640,height:400},mode:'maximized',showGraph:true,graphs:new Map([['p1:z',{angle:-.65,tilt:.55,zoom:1.2,original:false,comparison:true}],['p1:z:raw',true]])};
const a=L.capture(d,new Map([['p1',p]]),p);assert.equal(a.windows[0].graphs.length,1);assert.deepEqual(L.parse(JSON.stringify(a),d),a);assert.equal(a.active,'p1');
p.rect.x=99;assert.equal(a.windows[0].rect.x,10);assert(!JSON.stringify(a).includes('raw'));
for(const mutate of [x=>x.version=2,x=>x.definition='wrong',x=>x.active='missing',x=>x.windows.push(x.windows[0]),x=>x.windows[0].id='unknown',x=>x.windows[0].rect.width=-1,x=>x.windows[0].rect.x=null,x=>x.windows[0].mode='bad',x=>x.windows[0].graphs[0].zoom=2,x=>x.windows[0].graphs[0].key='bad',x=>x.windows[0].showGraph='yes']){const b=JSON.parse(JSON.stringify(a));mutate(b);assert.throws(()=>L.validate(b,d));}
assert.throws(()=>L.parse('{',d));assert.throws(()=>L.parse(' '.repeat(1024*1024+1),d));
const extra=JSON.parse(JSON.stringify(a));extra.bin='private';extra.windows[0].values=[999];assert.deepEqual(L.validate(extra,d),a);
assert.deepEqual(L.capture(d,new Map(),null).windows,[]);
console.log('PASS: layout roundtrip, copied geometry, graph state, raw exclusion, wrong-definition/invalid/oversize refusal and unknown payload removal');

const old=JSON.parse(JSON.stringify(a));delete old.windows[0].graphs[0].allComparisons;delete old.windows[0].graphs[0].hiddenSlots;assert.equal(L.validate(old,d).windows[0].graphs[0].allComparisons,false);
const multi=JSON.parse(JSON.stringify(a));Object.assign(multi.windows[0].graphs[0],{allComparisons:true,hiddenSlots:[1,4]});assert.deepEqual(L.parse(JSON.stringify(multi),d),multi);
for(const hiddenSlots of [[0],[5],[1,1],['2'],null]){const invalid=JSON.parse(JSON.stringify(multi));invalid.windows[0].graphs[0].hiddenSlots=hiddenSlots;assert.throws(()=>L.validate(invalid,d));}
console.log('PASS: backward-compatible overlay preferences, hidden-slot roundtrip and invalid/duplicate slots refusal');

const utility={utility:true,item:{id:'__hex'},rect:{x:0,y:0,width:600,height:400},mode:'normal',graphs:new Map()};assert.equal(L.capture(d,new Map([['p1',p],['__hex',utility]]),utility).windows.length,1);assert.equal(L.capture(d,new Map([['__hex',utility]]),utility).active,null);

const linkedDefinition={...d,items:[{id:'p1',fields:[{key:'p1:z',role:'z',rows:2,cols:3}]}]};
const linked=L.capture(linkedDefinition,new Map([['p1',{...p,linked:true,cursor:{key:'p1:z',index:2,address:555}}]]),p);
assert.equal(L.parse(JSON.stringify(linked),linkedDefinition).windows[0].linked,true);
assert(!JSON.stringify(linked).includes('cursor'));
assert.throws(()=>L.validate(linked,d));
linked.windows[0].linked='true';assert.throws(()=>L.validate(linked,linkedDefinition));
delete linked.windows[0].linked;assert.equal(L.validate(linked,linkedDefinition).windows[0].linked,false);
