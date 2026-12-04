'use strict';
// Smoke-test the shipped script order against the shipped HTML IDs. Missing UI
// elements or initialization ordering errors must fail before packaging.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('web/index.html','utf8'),ids=new Map();
class Node{
 constructor(dataset={}){this.dataset=dataset;this.files=[];this.listeners={};this.classList={add(){},remove(){},toggle(){},contains(){return false;}};}
 addEventListener(name,fn){this.listeners[name]=fn;}getAttribute(){return null;}setAttribute(){}replaceChildren(){}append(){}querySelector(){return null;}querySelectorAll(){return [];}focus(){}click(){this.onclick?.();}
}
for(const match of html.matchAll(/\bid="([^"]+)"/g))ids.set(match[1],new Node());
const buttons=[];for(const match of html.matchAll(/<button[^>]*data-(command|theme|layout)="([^"]+)"[^>]*>/g))buttons.push(new Node({[match[1]]:match[2]}));
const document={location:{protocol:'http:'},body:new Node({theme:'classic'}),getElementById:id=>{assert(ids.has(id),'Missing UI element '+id);return ids.get(id);},querySelector:selector=>selector.startsWith('meta')?{content:'test-token'}:null,querySelectorAll:selector=>selector==='[data-command]'?buttons.filter(b=>b.dataset.command):selector==='[data-theme]'?buttons.filter(b=>b.dataset.theme):selector==='[data-layout]'?buttons.filter(b=>b.dataset.layout):[],addEventListener(){},createElement:()=>new Node()};
const store=new Map(),context=vm.createContext({document,window:{addEventListener(){}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},console,Uint8Array,TextEncoder,TextDecoder,alert(){},confirm(){return true;},setTimeout(){},URL,Blob});
for(const match of html.matchAll(/<script src="\/([^"]+)"/g))vm.runInContext(fs.readFileSync('web/'+match[1],'utf8'),context,{filename:match[1]});
assert.equal(document.body.dataset.theme,'classic');assert.equal(ids.get('save').disabled,true);assert.equal(ids.get('copy-cells').disabled,true);assert.equal(typeof ids.get('hex-viewer').onclick,'function');
console.log('PASS: shipped HTML/script startup, menu wiring, classic default and unloaded-workspace command states');
