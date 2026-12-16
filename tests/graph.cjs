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

// A box is in screen space, not a rectangular set of row/column indices.
assert.deepEqual(G.boxIndices([{x:1,y:2},{x:1,y:2},{x:2,y:4},{x:3,y:5}],2,4,1,2),[0,1,2]);
assert.deepEqual(G.boxIndices([{x:-2,y:2},{x:300,y:260},{x:601,y:5}],0,0,800,400),[]);
assert(!controls[0].children.some(c=>c.textContent==='Box select'));
{
 const boxes=[],writes=[],rects=[],arcs=[],labels=[];
 const drawn=new Proxy({
  arc:(x,y,r)=>{if(r===3)arcs.push({x,y});},
  strokeRect:(...args)=>rects.push(args),fillText:text=>labels.push(text)
 },{get:(o,k)=>o[k]||noop});
 const mesh={...canvas,style:{},getContext:()=>drawn,getBoundingClientRect:()=>({left:40,top:25,width:300,height:125})};
 const state={angle:0,tilt:.6,zoom:1.2};
 const panel={graphs:new Map([['m:z',state]]),selected:new Map()};
 const field={...surfaceField,originals:[0,0,0,0],comparison:{values:[10,10,10,10]}};
 const setSelection=indices=>{
  panel.selected=new Map(indices.map(index=>['m:z:'+index,{key:'m:z',index}]));
 };
 setSelection([1]);
 box.graph(mesh,field,[4,4,4,4],panel,false,{
  onSelect:()=>assert.fail('A box must not trigger the single-point path'),
  onBoxSelect:(indices,first,last)=>{boxes.push([Array.from(indices),first,last]);setSelection(Array.from(indices));},
  safeRun:fn=>fn(),commit:async c=>writes.push(Array.from(c,v=>({...v}))),refresh:noop
 });
 const buttons=controls.at(-1).children;
 const select=buttons.find(b=>b.textContent==='Box select'),handle=buttons.find(b=>b.className==='surface-grip');
 const event=(x,y,extras={})=>({clientX:40+x/2,clientY:25+y/2,button:0,pointerId:4,...extras});
 const corners=(pt,pad=8)=>[event(pt.x-pad,pt.y-pad),event(pt.x+pad,pt.y+pad)];
 const pts=arcs.slice(-4);
 const from=corners(pts[2])[1],to=corners(pts[0])[0];
 select.onclick();assert.equal(mesh.style.cursor,'crosshair');
 mesh.onkeydown({key:'Escape'});assert.equal(select['aria-pressed'],'false');
 for(const cancel of ['Escape','onlostpointercapture','onpointercancel']){
  select.onclick();mesh.onpointerdown(from);mesh.onpointermove(to);
  assert.equal(boxes.length,0);assert.match(labels.at(-1),/2 points/);
  if(cancel==='Escape')keys.get('keydown')({key:'Escape'});else mesh[cancel](to);
  mesh.onpointerup(to);
  assert.equal(keys.size,0);assert.equal(select['aria-pressed'],'false');
 }
 assert.deepEqual([...panel.selected.keys()],['m:z:1']);
 select.onclick();mesh.onpointerdown(from);mesh.onpointermove(to);mesh.onpointerup(to);
 assert.deepEqual(boxes,[[[0,2],0,2]]);
 assert.equal(handle.textContent,'↕ Drag 2 cells');assert.equal(mesh.style.cursor,'');
 assert(rects.some(r=>r[2]<0&&r[3]<0));
 assert.equal(state.angle,0);assert.equal(state.tilt,.6);
 // Overlay-only box, missing point and accidental click leave selection intact.
 const overlay=G.project(0,10,2,2,state,0,10);overlay.y+=-15+57.5*state.zoom;
 for(const [a,b] of [corners(overlay),[event(0,0),event(30,20)],[from,from]]){
  mesh.onpointerdown({...a,altKey:true});mesh.onpointerup(b);
 }
 assert.equal(boxes.length,1);
 const [first,last]=corners(pts[3]);
 mesh.onpointerdown({...first,altKey:true,metaKey:true});mesh.onpointerup(last);
 assert.deepEqual(boxes.at(-1),[[0,2,3],3,3]);
 mesh.onpointerdown({...first,altKey:true,ctrlKey:true});mesh.onpointerup(last);
 assert.deepEqual(boxes.at(-1),[[0,2,3],3,3]);
 assert.equal(writes.length,0);
 const picked=pts[0];
 mesh.onpointerdown(event(picked.x,picked.y,{shiftKey:true}));
 mesh.onpointermove(event(picked.x,picked.y-27.6));mesh.onpointerup(event(picked.x,picked.y-27.6));
 assert.equal(writes.length,1);
 assert.deepEqual(writes[0].map(c=>[c.index,Math.round(c.value)]),[[0,6],[2,6],[3,6]]);
 mesh.onpointerdown(from);mesh.onpointermove(to);mesh.onpointerup(to);
 assert.notEqual(state.angle,0);
 const [a,b]=corners(arcs.at(-4),4);
 select.onclick();mesh.onpointerdown(a);mesh.onpointerup(b);
 assert.deepEqual(boxes.at(-1),[[0],0,0]);
 assert.equal(writes.length,1);
}
console.log('PASS: scaled, rotated and zoomed 3D boxes, overlap, union, cancellation, overlays and one grouped Shift-drag');

// WinOLS Classic uses the same projection for painting, hit tests and edits.
{
 const S=require('../web/surface.js');
 const view={angle:.36,tilt:.55,zoom:1};
 assert.equal(S.color(-.01),S.color(0));assert.equal(S.color(5),S.color(1));
 assert.equal(S.color(.5),'rgb(28,239,0)');
 for(const angle of [0,.36,1.57,2.8,-1,-2.5]){
  const camera={...view,angle,zoom:1.2};
  const q=S.project(0,1,.3,camera),r=S.project(0,1,.4,camera);
  assert(Math.abs(G.delta(q.y-r.y,100,true,camera)-10)<1e-9);
 }
 vm.runInContext(fs.readFileSync('web/surface.js','utf8'),box);
 box.window={devicePixelRatio:2};
 document.body.dataset.theme='winols-classic';
 const fills=[],labels=[],edits=[],selections=[];
 const drawContext=new Proxy({createLinearGradient:()=>({addColorStop:noop}),fillText:t=>labels.push(t),closePath:()=>fills.push(1)},
  {get:(o,k)=>o[k]??noop});
 const c={...canvas,clientWidth:900,clientHeight:440,getContext:()=>drawContext,style:{}};
 const field={key:'z',rows:2,cols:3,scale:1,bias:0,originals:[10,40,90,0,50,100]};
 const p={selected:new Map(),graphs:new Map(),fields:new Map([['x',{role:'x',values:[1000,2000,3000],units:'rpm'}]])};
 const options={safeRun:fn=>fn(),refresh:noop,commit:async changes=>edits.push(Array.from(changes)),
  onBoxSelect:indices=>{selections.push([...indices]);for(const index of indices)p.selected.set('z:'+index,{key:'z',index});}};
 box.graph(c,field,field.originals,p,false,options);
 assert.equal(c.width,1800);assert.equal(c.height,880);
 assert.equal(fills.length,6); // 2 quads, each 2 triangles and one mesh outline
 assert(labels.includes('X · rpm'));assert(labels.includes('Y · index'));
 const buttons=controls.at(-1).children;
 const heat=buttons.find(b=>b.textContent==='Heat map');
 const mesh=buttons.find(b=>b.textContent==='Mesh');
 heat.onclick();assert(mesh.disabled);heat.onclick();mesh.onclick();assert.equal(mesh['aria-pressed'],'false');
 const event=(x,y,extra={})=>({clientX:x,clientY:y,button:0,pointerId:77,...extra});
 const points=field.originals.map((v,i)=>S.point(i,v,field,view,0,100));
 const x=Math.max(points[0].x,points[3].x)+5;
 c.onpointerdown(event(0,0,{altKey:true}));c.onpointerup(event(x,250));
 assert.deepEqual(selections,[[0,3]]);
 const q=points[0];
 c.onpointerdown(event(q.x,q.y,{shiftKey:true}));c.onpointermove(event(q.x,q.y-11.5));c.onpointerup();
 assert.deepEqual(edits[0].map(e=>[e.index,e.value]),[[0,20],[3,10]]);
 p.slice=true;p.row=1;
 box.graph(c,field,field.originals,p,false,options);
 assert.equal(c.contextAt(event(300,127.5)).point.index,4);
 assert.equal(c.contextAt(event(300,12)).point,null);
 assert.equal(c.contextAt(null).point,null);
 c.onpointerdown(event(300,127.5));c.onpointermove(event(300,110));c.onpointerup();
 assert.deepEqual(edits[1].map(e=>[e.index,e.value]),[[4,60]]);
 assert.deepEqual(field.originals,[10,40,90,0,50,100]);
 console.log('PASS: Classic heat and mesh, physical and fallback axes, HiDPI, box selection, Z group delta and 2D row offsets');
}

{
 const points=[{x:300,y:125},{x:601,y:120}];
 const rect={left:100,top:50,width:1200,height:500};
 assert.equal(G.hitTest(points,rect,704,304),0);
 assert.equal(G.hitTest(points,rect,715,304),null);
 assert.equal(G.hitTest(points,rect,1302,290),null);
 const menu=require('../web/context-menu.js');
 assert.deepEqual(menu.place(990,690,210,500,1000,700),[786,196]);
 assert.deepEqual(menu.place(-4,15,220,300,196,200),[0,0]);
 const field={key:'z',rows:3,cols:3,values:[0,0,0,0,0,1,0,0,0],originals:Array(9).fill(0)};
 const shape=indices=>menu.shape(indices.map(index=>({index,key:'z'})),field);
 assert.deepEqual(shape([5,1,4,2]),{rows:2,cols:2,rectangle:true,changed:true});
 assert.equal(shape([1,2,4]).rectangle,false);
 assert.equal(shape([1]).changed,false);
 assert.equal(shape([]).rectangle,false);
 assert.equal(menu.native({closest:s=>s.includes('input')}),true);
 assert.equal(menu.native({closest:s=>s.includes('input')||s.includes('data-cell')}),false);
 console.log('PASS: context hit testing, viewport clamping, selection shape and native text editing');
}
