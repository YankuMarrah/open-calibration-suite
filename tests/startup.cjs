'use strict';
// Smoke-test the shipped script order against the shipped HTML IDs. Missing UI
// elements or initialization ordering errors must fail before packaging.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync('web/index.html','utf8'),ids=new Map();
class Node{
 constructor(dataset={}){this.dataset=dataset;this.style={};this.clientWidth=1200;this.clientHeight=800;this.files=[];this.listeners={};this.classList={add(){},remove(){},toggle(){},contains(){return false;}};}
 addEventListener(name,fn){this.listeners[name]=fn;}getAttribute(){return null;}setAttribute(){}replaceChildren(...nodes){this.children=nodes;}append(...nodes){this.children=(this.children||[]).concat(nodes);}showModal(){this.open=true;}close(){this.open=false;}remove(){}querySelector(){return null;}querySelectorAll(){return [];}focus(){}click(){this.onclick?.();}
}
for(const match of html.matchAll(/\bid="([^"]+)"/g))ids.set(match[1],new Node());
const buttons=[];for(const match of html.matchAll(/<button[^>]*data-(command|theme|layout)="([^"]+)"[^>]*>/g))buttons.push(new Node({[match[1]]:match[2]}));
const document={location:{protocol:'http:'},body:new Node({theme:'classic'}),getElementById:id=>{assert(ids.has(id),'Missing UI element '+id);return ids.get(id);},querySelector:selector=>selector.startsWith('meta')?{content:'test-token'}:null,querySelectorAll:selector=>selector==='[data-command]'?buttons.filter(b=>b.dataset.command):selector==='[data-theme]'?buttons.filter(b=>b.dataset.theme):selector==='[data-layout]'?buttons.filter(b=>b.dataset.layout):[],addEventListener(){},createElement:()=>new Node()};
const store=new Map(),context=vm.createContext({document,window:{addEventListener(){}},localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)},console,Uint8Array,TextEncoder,TextDecoder,alert(){},confirm(){return true;},setTimeout(){},URL,Blob});
for(const match of html.matchAll(/<script src="\/([^"]+)"/g))vm.runInContext(fs.readFileSync('web/'+match[1],'utf8'),context,{filename:match[1]});
assert.equal(document.body.dataset.theme,'classic');assert.equal(ids.get('save').disabled,true);assert.equal(ids.get('copy-cells').disabled,true);assert.equal(typeof ids.get('hex-viewer').onclick,'function');
console.log('PASS: shipped HTML/script startup, menu wiring, classic default and unloaded-workspace command states');

(async()=>{
 // Run the actual menu restore handler; no edit/save endpoint may be called.
 vm.runInContext(`
 definition={sha256:'fixture',items:[{id:'one',fields:[{key:'one:z'}]}]};
 changed=3;original=new Uint8Array([1,2,3]);
 const requests=[];api=async path=>{requests.push(path);if(path!=='receipt')throw Error('Unexpected mutation endpoint');return{changes:[1,2,3],checksum_recalculated:false};};
 openPanel=async item=>{const p={item,node:el('section'),graphs:new Map(),fields:new Map(),selected:new Map()};panels.set(item.id,p);windows.register(p);};
 renderPanel=async()=>{};
 `,context);
 ids.get('import-layout').click();await vm.runInContext('busy',context);
 const body=ids.get('tool-body').children;
 body[2].value=JSON.stringify({format:'ocs-layout',version:1,definition:'wrong',active:null,windows:[]});
 body[3].click();await vm.runInContext('busy',context);
 assert.match(ids.get('tool-error').textContent,/different XDF/);assert.equal(vm.runInContext('panels.size',context),0);
 body[2].value=JSON.stringify({format:'ocs-layout',version:1,definition:'fixture',active:'one',windows:[{id:'one',rect:{x:1,y:2,width:700,height:400},mode:'minimized',showGraph:true,graphs:[]}]});
 body[3].click();await vm.runInContext('busy',context);
 assert.equal(vm.runInContext("panels.get('one').showGraph",context),true);
 assert.equal(vm.runInContext("panels.get('one').mode",context),'minimized');
 assert.equal(vm.runInContext('changed',context),3);assert.equal(vm.runInContext('original[2]',context),3);
 assert.equal(vm.runInContext("requests.join(',')",context),'receipt');
 assert.equal(ids.get('tool-dialog').open,false);
 console.log('PASS: actual layout restore menu, invalid-XDF refusal before replacement, presentation restore and read-only API boundary');
})().catch(e=>{console.error(e);process.exitCode=1;});
