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
const document={location:{protocol:'http:'},body:new Node({theme:'classic'}),getElementById:id=>{assert(ids.has(id),'Missing UI element '+id);return ids.get(id);},querySelector:selector=>selector.startsWith('meta')?{content:'test-token'}:null,querySelectorAll:selector=>selector==='[data-command]'?buttons.filter(b=>b.dataset.command):selector==='button[data-theme]'?buttons.filter(b=>b.dataset.theme):selector==='[data-layout]'?buttons.filter(b=>b.dataset.layout):[],addEventListener(){},createElement:()=>new Node()};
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
 vm.runInContext(`
 original=new Uint8Array(128);const diffRequests=[];
 api=async(path,data={})=>{diffRequests.push({path,data});if(path==='hex')return{address:Number(data.address),working:[7,8]};if(path!=='diff')throw Error('Unexpected mutation');return{total:102,baseline:'test.bin',offset:data.offset,rows:data.offset===100?[{address:120,baseline:1,working:2}]:[{address:48,baseline:3,working:4}],next_offset:data.offset===100?null:100};};
 let exported=null;download=(bytes,name)=>{exported={bytes,name};};
 `,context);
 ids.get('difference-list').click();await vm.runInContext('busy',context);
 let diffBody=ids.get('tool-body').children;
 assert.equal(diffBody[4].disabled,true);assert.equal(diffBody[5].disabled,false);
 diffBody[5].click();await vm.runInContext('busy',context);
 assert.equal(diffBody[5].disabled,true);assert.equal(diffBody[4].disabled,false);
 diffBody[6].click();assert.match(vm.runInContext('exported.bytes',context),/0x78,01,02/);
 diffBody[1].value='0x20';diffBody[2].value='0x80';diffBody[3].click();await vm.runInContext('busy',context);
 assert.equal(vm.runInContext('diffRequests[2].data.offset',context),0);
 assert.equal(vm.runInContext('diffRequests[2].data.start',context),'0x20');
 const inspect=diffBody[8].children[0].children[1].children[3].children[0];inspect.click();await vm.runInContext('busy',context);
 assert.equal(vm.runInContext('diffRequests[3].path',context),'hex');
 assert.equal(vm.runInContext('diffRequests[3].data.address',context),'0x30');
 assert.equal(vm.runInContext('changed',context),3);
 console.log('PASS: actual diff menu pagination/filter reset, current-page CSV, direct hex inspection and no edit endpoints');

})().catch(e=>{console.error(e);process.exitCode=1;});

// Exercise the real global menu listeners without a clipboard or a BIN.
{
 const listeners={},body=new Node(),target=new Node();
 const env={document:{body,querySelectorAll:()=>[],addEventListener:(k,v)=>listeners[k]=v},
  window:{innerWidth:900,innerHeight:500,addEventListener(){}},el:(tag,text)=>Object.assign(new Node(),{textContent:text}),
  $:id=>ids.get(id),panels:new Map()};
 vm.runInNewContext(fs.readFileSync('web/context-menu.js','utf8')+';WorkspaceMenu.init();',env);
 target.closest=()=>null;target.getBoundingClientRect=()=>({left:22,top:45,height:20});
 let prevented=0;
 const event={target,clientX:890,clientY:430,preventDefault:()=>prevented++,stopPropagation(){}};
 listeners.contextmenu(event);
 assert.equal(prevented,1);
 const popup=body.children[0];
 assert.equal(popup.children[0].textContent,'Workspace');
 assert.equal(popup.children.find(b=>b.textContent==='Tile windows').disabled,true);
 let removed=false;popup.remove=()=>removed=true;
 listeners.keydown({...event,key:'Escape'});
 assert(removed);
 target.closest=s=>s.includes('input');
 listeners.contextmenu(event);assert.equal(prevented,2);
 assert.equal(body.children.length,1);
 console.log('PASS: workspace context event, disabled commands, Escape and text input exemption');
}
