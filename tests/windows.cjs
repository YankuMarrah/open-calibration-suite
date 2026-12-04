'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const Geometry=require('../web/window-manager.js');
assert.deepEqual(Geometry.clamp({x:-2,y:999,width:100,height:999},{width:800,height:600}),{x:0,y:0,width:320,height:600});
assert.equal(Geometry.tile(1,{width:800,height:600})[0].width,800);
assert.deepEqual(Geometry.tile(0,{width:800,height:600}),[]);
const scalar=Geometry.initial({fields:[{role:'value',rows:1,cols:1}]},0,{width:1000,height:800});
const table=Geometry.initial({fields:[{role:'z',rows:16,cols:12}]},1,{width:1000,height:800});
assert(table.width>scalar.width);assert(table.height>scalar.height);
class Element{
 constructor(){this.style={};this.dataset={};this.listeners={};this.children=[];const set=new Set();this.classList={add:v=>set.add(v),toggle:(v,on)=>on?set.add(v):set.delete(v),contains:v=>set.has(v)};}
 addEventListener(event,fn){this.listeners[event]=fn;}
 removeEventListener(event){delete this.listeners[event];}
 setPointerCapture(){}setAttribute(){}append(e){this.children.push(e);}replaceChildren(){this.children=[];}querySelector(){return null;}remove(){this.removed=true;}
}
const list=new Element(),host={clientWidth:1012,clientHeight:812},panels=new Map(),storage=new Map();
const context=vm.createContext({document:{getElementById:()=>list,createElement:()=>new Element()},window:{addEventListener:()=>{}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
vm.runInContext(fs.readFileSync('web/window-manager.js','utf8'),context);
const manager=context.createWindowManager({host,panels});manager.setScope('synthetic');
const p={item:{id:'a',title:'Scalar',fields:[{role:'value',rows:1,cols:1}]},node:new Element()};panels.set('a',p);manager.register(p);const title=new Element();manager.bind(p,title);assert.equal(p.node.children.length,8);
const start={...p.rect},event={button:0,target:{closest:()=>null},clientX:10,clientY:10,pointerId:1,preventDefault(){}};
title.listeners.pointerdown(event);title.listeners.pointermove({clientX:40,clientY:35});title.listeners.pointerup();assert.equal(p.rect.x,start.x+30);assert.equal(p.rect.y,start.y+25);assert(storage.size>0);
const resize=p.node.children.find(e=>e.className==='resize-grip grip-se');const width=p.rect.width;
resize.listeners.pointerdown(event);resize.listeners.pointermove({clientX:110,clientY:60});resize.listeners.pointerup();assert.equal(p.rect.width,width+100);
manager.setMode(p,'maximized');assert.equal(p.node.style.width,'1000px');manager.setMode(p,'normal');assert.equal(p.rect.width,width+100);manager.setMode(p,'minimized');assert.equal(p.node.style.height,'29px');manager.next();assert.equal(p.mode,'normal');
manager.close(p);assert.equal(panels.size,0);assert(p.node.removed);
const reopened={item:p.item,node:new Element()};panels.set('a',reopened);manager.register(reopened);assert.equal(reopened.rect.width,width+100);manager.arrange('tile');assert.equal(reopened.rect.width,1000);manager.closeAll();assert.equal(panels.size,0);
console.log('PASS: shape-based initial sizes, bounds, tile geometry, drag/resize, minimize/maximize/restore, remembered geometry, activate and close');
