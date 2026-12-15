'use strict';
const assert=require('node:assert/strict'),G=require('../web/graph.js');
const f={originals:[0,10],scale:.5,bias:-10,rawOnly:false,mask:0,comparison:{values:[5,20],raw:[30,60]}};
let s=G.datasets(f,[1,2],false,{});assert.equal(s.length,3);assert.deepEqual(G.range(s),{lo:0,range:20});
s=G.datasets(f,[22,24],true,{});assert.deepEqual(s[1].values,[20,40]);assert.deepEqual(s[2].values,[30,60]);
assert.equal(G.datasets(f,[1,2],false,{original:false,comparison:false}).length,1);
assert.equal(G.datasets({...f,comparison:null},[1,2],false,{}).length,2);
assert.deepEqual(G.range([{values:[5,5]}]),{lo:5,range:1});
assert.deepEqual(G.project(0,5,1,1,{},5,1),{x:30,y:215});
assert.deepEqual(G.project(2,10,3,1,{},0,10),{x:570,y:40});
const state={angle:0,tilt:.5,zoom:1.6},a=G.project(4,10,3,3,state,0,20),b=G.project(4,11,3,3,state,0,20);
assert(Math.abs(G.delta(a.y-b.y,20,true,state)-1)<1e-12);
assert.deepEqual(f.originals,[0,10]);assert.deepEqual(f.comparison.values,[5,20]);
console.log('PASS: graph overlay sources, raw conversion, visibility, finite range, column curves, singleton projection and zoom-correct edit delta');
// Exercise the shipped canvas binding, including UI-only controls and pointer commit.
const vm=require('node:vm'),fs=require('node:fs');
const controls=[],noop=()=>{},ctx=new Proxy({},{get:()=>noop,set:()=>true});
const document={body:{dataset:{theme:'classic'}},createElement(tag){return {tag,children:[],append(n){this.children.push(n);},setAttribute(k,v){this[k]=v;}};}};
const box={document,module:{exports:{}},console};vm.createContext(box);vm.runInContext(fs.readFileSync('web/graph.js','utf8'),box);
const canvas={getContext:()=>ctx,before:n=>controls.push(n),getBoundingClientRect:()=>({left:0,top:0,width:600,height:250}),setPointerCapture:noop};
const original=[0,10],working=[0,10],commits=[];const panel={graphs:new Map()};
box.graph(canvas,{key:'curve',rows:1,cols:2,originals:original,scale:1,bias:0},working,panel,false,{safeRun:fn=>fn(),commit:async c=>commits.push(c),refresh:async()=>{}});
assert.equal(controls[0].children[1].disabled,true);
controls[0].children[0].onclick();assert.equal(commits.length,0);
canvas.onpointerdown({button:0,clientX:30,clientY:215,pointerId:1});canvas.onpointermove({clientX:30,clientY:197.5});canvas.onpointerup();
assert.equal(commits.length,1);assert.equal(commits[0][0].value,1);assert.deepEqual(working,[0,10]);assert.deepEqual(original,[0,10]);
console.log('PASS: actual graph control binding, missing comparison disabled, view-only toggle, pointer edit and source immutability');

const multi={...f,comparison:{slot:2,name:'active',values:[10,20],raw:[40,60]},comparisons:[1,2,3,4].map(slot=>({slot,name:'test '+slot,values:[slot,slot*10],raw:[slot+20,slot+40]}))};
let overlays=G.datasets(multi,[1,2],false,{allComparisons:true});assert.equal(overlays.length,6);assert.equal(new Set(overlays.slice(2).map(s=>s.color)).size,4);assert.match(overlays[3].name,/Slot 2/);
overlays=G.datasets(multi,[1,2],true,{allComparisons:true,hiddenSlots:[2,4]});assert.deepEqual(overlays.slice(2).map(s=>s.slot),[1,3]);assert.deepEqual(overlays[2].values,[21,41]);
assert.deepEqual(G.datasets(multi,[1,2],false,{}).slice(2).map(s=>s.slot),[2]);assert.equal(G.datasets(multi,[1,2],false,{allComparisons:true,comparison:false}).length,2);
assert.deepEqual(G.datasets({...multi,mask:1},[0,1],true,{allComparisons:true})[2].values,[1,10]);
assert.equal(G.range(G.datasets(multi,[1,2],false,{allComparisons:true,hiddenSlots:[4]})).range,30);
console.log('PASS: all-slot overlays, unique colors, hidden-slot filtering, active-only fallback, raw/mask source selection and visible-only range');

// Exercise actual canvas gestures at the positions painted by the renderer.
const arcs=[],picks=[],writes=[],surfacePanel={graphs:new Map()};
const recorder=new Proxy({arc:(x,y,r)=>arcs.push({x,y,r})},{get:(o,k)=>o[k]||noop});
const mesh={...canvas,getContext:()=>recorder};
const surfaceField={key:'m:z',rows:2,cols:2,originals:[1,2,3,4],scale:1,bias:0};
const draw=box.graph(mesh,surfaceField,[1,2,3,4],surfacePanel,false,{
 safeRun:fn=>fn(),commit:async c=>writes.push(c),refresh:noop,
 onSelect:index=>{picks.push(index);surfacePanel.cursor={key:'m:z',index};draw();}
});
const pt=arcs[2],down={clientX:pt.x,clientY:pt.y,button:0,pointerId:1};
mesh.onpointerdown(down);mesh.onpointerup(down);
assert.deepEqual(picks,[2]);assert.deepEqual(writes,[]);
assert(arcs.some(a=>a.r===6&&a.x===pt.x&&a.y===pt.y));
mesh.onpointerdown({...down,shiftKey:true});mesh.onpointerup(down);
assert.equal(writes.length,0);
mesh.onpointerdown({...down,shiftKey:true});
mesh.onpointermove({...down,clientY:pt.y-23});mesh.onpointercancel();mesh.onpointerup(down);
assert.equal(writes.length,0);
mesh.onpointerdown({...down,shiftKey:true});
mesh.onpointermove({...down,clientY:pt.y-23});mesh.onpointerup(down);
assert.equal(writes.length,1);assert.equal(writes[0][0].key,'m:z');
assert.equal(writes[0][0].index,2);assert.equal(writes[0][0].value,3.6);
const count=picks.length;
mesh.onpointerdown(down);mesh.onpointermove({...down,clientX:pt.x+40});mesh.onpointerup(down);
assert.equal(picks.length,count);assert.equal(writes.length,1);
console.log('PASS: point selection, marker, cancellation, rotation and single surface commit');

surfacePanel.selected=new Map([0,1,2].map(index=>['m:z:'+index,{key:'m:z',index}]));
arcs.length=0;draw();
assert.equal(arcs.filter(a=>a.r===4).length,2);
assert.equal(arcs.filter(a=>a.r===6).length,1);
surfacePanel.selected.delete('m:z:2');arcs.length=0;draw();
assert.equal(arcs.filter(a=>a.r===4).length,2);
assert.equal(arcs.filter(a=>a.r===6).length,0);
assert.equal(writes.length,1);
console.log('PASS: multiple graph selections and toggling the current point off without writing');

// Exercise Shift-drag and the grip against real canvas projections. Index 1
// stays unselected, and axis cells are never part of a surface edit.
const keys=new Map();
document.addEventListener=(name,fn)=>keys.set(name,fn);
document.removeEventListener=name=>keys.delete(name);
function groupFixture({rawMode=false,disabled=false}={}){
 const commits=[],picks=[],arcs=[],hints=[];
 const ctx=new Proxy({arc:(x,y,r)=>arcs.push({x,y,r}),fillText:t=>hints.push(t)},{get:(o,k)=>o[k]||noop});
 const mesh={...canvas,getContext:()=>ctx};
 const working=[2,4,6,8],field={...surfaceField,disabled,scale:.5,bias:0,originals:rawMode?[1,2,3,4]:[2,4,6,8],flags:2};
 const selected=new Map([0,2,3].map(index=>['m:z:'+index,{key:'m:z',index}]));
 selected.set('m:x:0',{key:'m:x',index:0});
 const panel={graphs:new Map(),selected};
 box.graph(mesh,field,working,panel,rawMode,{
  safeRun:fn=>fn(),commit:async c=>commits.push(Array.from(c,v=>({...v}))),refresh:noop,
  onSelect:index=>{picks.push(index);selected.clear();}
 });
 const grip=controls.at(-1).children.find(b=>b.className==='surface-grip');
 grip.setPointerCapture=noop;
 const start={clientX:arcs[2].x,clientY:arcs[2].y,button:0,shiftKey:true,pointerId:7};
 return {mesh,working,selected,commits,picks,arcs,hints,grip,start};
}
{
 const {mesh,working,selected,commits,picks,arcs,hints,grip,start}=groupFixture();
 assert.equal(grip.textContent,'↕ Drag 3 cells');
 mesh.onpointerdown(start);
 mesh.onpointermove({...start,clientY:start.clientY-9});
 mesh.onpointermove({...start,clientY:start.clientY-29});
 assert.equal(commits.length,0);
 assert.match(hints.at(-1),/3 cells · Δ \+1.5/);
 const points=arcs.filter(pt=>pt.r===3);
 for(let i=0;i<4;i++)assert(Math.abs(points[i].y-points.at(i-4).y-(i===1?0:28.75))<1e-8);
 mesh.onpointerup(start);mesh.onlostpointercapture(start);
 assert.equal(commits.length,1);
 assert.deepEqual(commits[0].map(c=>[c.index,c.value,c.mode]),[[0,3.5,'converted'],[2,7.5,'converted'],[3,9.5,'converted']]);
 assert.deepEqual(working,[2,4,6,8]);assert.equal(selected.size,4);assert.deepEqual(picks,[]);
 assert.equal(keys.size,0);
}
{
 const {grip,start,commits,mesh}=groupFixture({rawMode:true});
 for(const cancel of ['escape','onpointercancel','onlostpointercapture']){
  grip.onpointerdown(start);grip.onpointermove({...start,clientY:start.clientY+58});
  if(cancel==='escape')keys.get('keydown')({key:'Escape'});else grip[cancel](start);
  grip.onpointerup(start);
 }
 grip.onpointerdown(start);grip.onpointermove({...start,clientY:start.clientY+4});grip.onpointerup(start);
 assert.equal(commits.length,0);
 grip.onpointerdown(start);grip.onpointermove({...start,clientY:start.clientY+58});grip.onpointerup(start);
 assert.deepEqual(commits[0].map(c=>[c.index,c.value,c.mode]),[[0,-1,'raw'],[2,3,'raw'],[3,5,'raw']]);
 assert.equal(commits.length,1);
}
{
 const {mesh,grip,start,commits}=groupFixture({disabled:true});
 assert.equal(grip.disabled,true);
 mesh.onpointerdown(start);mesh.onpointermove({...start,clientY:start.clientY-30});mesh.onpointerup(start);
 assert.equal(commits.length,0);
}
{
 const {mesh,start,arcs,commits,picks}=groupFixture();
 const outside={...start,clientX:arcs[1].x,clientY:arcs[1].y};
 mesh.onpointerdown(outside);mesh.onpointermove({...outside,clientY:outside.clientY-20});mesh.onpointerup(outside);
 assert.deepEqual(picks,[1]);assert.deepEqual(commits[0].map(c=>c.index),[1]);
}
assert.equal(G.snapDelta(-.25,{flags:0,scale:-.5},false),-.5);
assert.equal(G.snapDelta(.375,{flags:0x10000,scale:1},true),.375);
console.log('PASS: grouped surface preview, single commit, reverse raw grip, snap, escape, lost capture, disabled field and isolated edits');
