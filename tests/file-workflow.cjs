'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
function harness(protocol='http:'){
 const ids=Object.fromEntries(['xdf','bin','workspace-files','load-error','open','open-latest'].map(id=>[id,{files:[],listeners:{},hidden:true,addEventListener(event,fn){this.listeners[event]=fn;}}]));
 const jobs=[],calls=[],errors=[];let generation=0;let refusal=false,allow=true;
 const document={location:{protocol},getElementById:id=>ids[id]};
 const context=vm.createContext({document});vm.runInContext(fs.readFileSync('web/file-workflow.js','utf8'),context);
 context.initializeFileWorkflow({document,enqueue:fn=>jobs.push(fn),latest:async()=>({xdf:{name:'current.xdf'},bin:{name:'original.bin'},project:{revision:++generation}}),load:async(x,b,p)=>{calls.push([x,b,p]);if(refusal)throw Error('Bad XML');},onError:e=>errors.push(e),confirmReplace:()=>allow});
 return{ids,calls,errors,jobs,async drain(){while(jobs.length)await jobs.shift()();},set refuse(value){refusal=value;},set allow(value){allow=value;}};
}
(async()=>{
 for(const first of ['xdf','bin']){
  const h=harness(),second=first==='xdf'?'bin':'xdf';h.ids[first].files=[{name:first+'.file'}];h.ids[first].listeners.change();await h.drain();assert.equal(h.calls.length,0);
  h.ids[second].files=[{name:second+'.file'}];h.ids[second].listeners.change();await h.drain();assert.equal(h.calls.length,1);assert.match(h.ids['workspace-files'].textContent,/xdf.file/);assert.match(h.ids['workspace-files'].textContent,/bin.file/);
  h.ids.xdf.listeners.change();await h.drain();assert.equal(h.calls.length,1);
  h.ids.open.onclick();await h.drain();assert.equal(h.calls.length,2);
  h.allow=false;h.ids.bin.files=[{name:'other.bin'}];h.ids.bin.listeners.change();await h.drain();assert.equal(h.calls.length,2);
 }
 const h=harness();h.ids.xdf.files=[{name:'bad.xdf'}];h.ids.bin.files=[{name:'input.bin'}];h.refuse=true;h.ids.xdf.listeners.change();await h.drain();assert.equal(h.ids['load-error'].hidden,false);assert.match(h.errors[0],/Bad XML/);
 h.refuse=false;h.ids.bin.listeners.change();await h.drain();assert.equal(h.ids['load-error'].hidden,true);assert.equal(h.calls.length,2);
 const pending=harness();pending.ids.open.onclick();await pending.drain();assert.match(pending.errors[0],/Choose an XDF/);
 const local=harness('file:');assert.equal(local.ids.xdf.disabled,true);assert.equal(local.ids.open.disabled,true);assert.match(local.errors[0],/Start-macOS.command/);
 const queued=harness();queued.ids.xdf.files=[{name:'input.xdf'}];queued.ids.xdf.listeners.change();queued.ids.bin.files=[{name:'input.bin'}];queued.ids.bin.listeners.change();await queued.drain();assert.equal(queued.calls.length,1);
 const a=harness(),latest=a.ids['open-latest'];
 latest.onclick();await a.drain();assert.equal(a.calls[0][2].revision,1);
 a.allow=false;latest.onclick();await a.drain();assert.equal(a.calls.length,1);
 a.allow=true;latest.onclick();await a.drain();assert.equal(a.calls[1][2].revision,2);
 a.refuse=true;latest.onclick();await a.drain();assert.match(a.ids['workspace-files'].textContent,/Project v2/);
 a.refuse=false;a.ids.open.onclick();await a.drain();assert.equal(a.calls.at(-1)[2].revision,2);
 a.ids.bin.files=[{name:'other.bin'}];a.ids.bin.listeners.change();await a.drain();
 assert.equal(a.calls.at(-1)[0].name,'current.xdf');assert.equal(a.calls.at(-1)[2],undefined);
 assert.doesNotMatch(a.ids['workspace-files'].textContent,/Project/);
 console.log('PASS: real file selection in either order, automatic load, duplicate prevention, explicit reload, unsaved cancellation, error/retry, direct-file launch guidance');
})().catch(error=>{console.error(error);process.exitCode=1;});
