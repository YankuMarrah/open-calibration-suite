'use strict';
const $=id=>document.getElementById(id),token=document.querySelector('meta[name="ocs-token"]').content;
let definition=null, original=null, profile=null, changed=0, panels=new Map(), busy=Promise.resolve();
const status=text=>$('status').textContent=text;
function safeRun(fn){busy=busy.then(fn).catch(e=>{status('Error · '+e.message);});return busy;}
async function api(path,data={}){
 let r;
 try{r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json','X-OCS-Token':token},body:JSON.stringify(data)});}
 catch(_){throw Error('Local editor is unavailable. Start the app launcher and use the browser window it opens');}
 let result;try{result=await r.json();}catch(_){throw Error('This page is connected to an incompatible or stopped app. Restart using the launcher');}
 if(!r.ok)throw Error(r.status===403?'This page has expired. Refresh it or reopen the app using its launcher':result.error||'Request failed');
 return result;
}
function base64(bytes){let out='';for(let i=0;i<bytes.length;i+=32768)out+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(out);}
function unbase64(text){return Uint8Array.from(atob(text),c=>c.charCodeAt(0));}
function download(bytes,name,type='application/octet-stream'){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);}
function el(tag,text,cls){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;}
function report(receipt){changed=receipt.changes.length;status(`${changed?'● Modified':'Unmodified'} · ${changed} changed bytes · original preserved · checksums ${receipt.checksum_recalculated?'repaired':'not recalculated'}`);document.title=(changed?'● ':'')+'Open Calibration Suite';}
async function loadWorkspace(x,b){
 status('Opening '+x.name+' + '+b.name+'…');
 const bytes=new Uint8Array(await b.arrayBuffer());
 if(!bytes.length || bytes.length>16*1024*1024)throw Error('BIN must be between 1 byte and 16 MiB');
 if(!x.size || x.size>32*1024*1024)throw Error('XDF must be between 1 byte and 32 MiB');
 const result=await api('open',{xdf:base64(new Uint8Array(await x.arrayBuffer())),bin:base64(bytes),name:b.name});
 definition=result;original=bytes;panels.clear();$('panels').replaceChildren();$('search').value='';
 $('notice').textContent=result.title+' · '+result.items.length+' parameters · '+b.name+' ('+bytes.length.toLocaleString()+' bytes)\n'+result.warnings.join('\n');
 changed=0;renderTree();report(await api('receipt'));
 const firstCategory=$('tree').querySelector('details');if(firstCategory)firstCategory.open=true;
}
initializeFileWorkflow({document,enqueue:safeRun,load:loadWorkspace,onError:message=>status('Open failed · '+message),confirmReplace:()=>!changed||confirm('Discard unsaved edits and open the selected files?')});
function renderTree(){if(!definition)return;const query=$('search').value.toLowerCase(),groups=new Map();for(const item of definition.items){if(![item.title,item.description,...item.categories].join(' ').toLowerCase().includes(query))continue;for(const name of [...new Set(item.categories.length?item.categories:['Uncategorized'])]){if(!groups.has(name))groups.set(name,[]);groups.get(name).push(item);}}
 const fragment=document.createDocumentFragment();for(const [name,items]of [...groups].sort((a,b)=>a[0].localeCompare(b[0]))){const d=el('details'),s=el('summary',name+' · '+items.length);d.open=!!query;d.append(s);for(const item of items){const b=el('button',item.title,'tree-item');b.dataset.kind=item.kind;b.onclick=()=>safeRun(()=>openPanel(item));d.append(b);}fragment.append(d);}$('tree').replaceChildren(fragment);}
$('search').oninput=renderTree;
async function openPanel(item){if(panels.has(item.id)){panels.get(item.id).node.scrollIntoView({behavior:'smooth'});return;}const p={item,node:el('section',undefined,'panel'),selected:new Map(),graphs:new Map()};panels.set(item.id,p);$('panels').append(p.node);await renderPanel(p);}
async function refresh(){for(const p of panels.values())await renderPanel(p);}
async function commit(changes){const receipt=await api('edit',{changes});report(receipt);await refresh();}
async function renderPanel(p){const head=el('h2',p.item.title),close=el('button','×');close.title='Close panel';close.onclick=()=>{p.node.remove();panels.delete(p.item.id);};const maximize=el('button','□');maximize.title='Maximize / restore panel';maximize.setAttribute('aria-label','Maximize / restore '+p.item.title);maximize.onclick=()=>{p.node.classList.toggle('maximized');maximize.setAttribute('aria-pressed',String(p.node.classList.contains('maximized')));};maximize.setAttribute('aria-pressed',String(p.node.classList.contains('maximized')));const controls=el('span',undefined,'window-controls');controls.append(maximize,close);head.append(controls);const meta=el('div',p.item.kind+' · definition ID '+p.item.sourceId,'meta'),desc=el('details',undefined,'description');desc.append(el('summary','Description / confidence / FR modules'),el('div',p.item.description));const tools=el('div',undefined,'tools'),value=el('input');value.type='number';value.step='any';value.placeholder='Value';value.setAttribute('aria-label','Bulk edit value');tools.append(value);
 for(const [name,op]of [['Set selected','set'],['Add to selected','add'],['Scale selected','scale']]){const b=el('button',name);b.onclick=()=>safeRun(async()=>{if(!p.selected.size)throw Error('Select cells with Ctrl/Cmd-click first');if(!value.value.trim())throw Error('Enter a bulk value');const changes=[];for(const {key,index,current,mode}of p.selected.values())changes.push({key,index,value:op==='set'?Number(value.value):op==='add'?current+Number(value.value):current*Number(value.value),mode});p.selected.clear();await commit(changes);});tools.append(b);}tools.append(el('small','Ctrl/Cmd-click cells to select · graph drag edits · Shift-drag surface point'));
 const nodes=[head,meta,desc,tools];for(const warning of p.item.warnings)nodes.push(el('div',warning,'error'));
 for(const descriptor of [...p.item.fields].sort((a,b)=>(a.role==='z'?-1:0)-(b.role==='z'?-1:0))){const area=el('div',undefined,'field');nodes.push(area);if(descriptor.error){area.append(el('div',descriptor.role+': '+descriptor.error+(descriptor.labels?.length?' · labels: '+descriptor.labels.join(', '):''),'error'));continue;}
 let f;try{f=await api('read',{key:descriptor.key});}catch(e){area.append(el('div',descriptor.role+': '+e.message,'error'));continue;}
 const rawMode=f.rawOnly || !!p.graphs.get(f.key+':raw');const line=el('h3',`${f.role.toUpperCase()} · ${f.rows} × ${f.cols} · ${f.units||'unitless'} · 0x${f.address.toString(16)} · ${f.bits} bit · ${f.equation}`);area.append(line);
 const label=el('label'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=rawMode;checkbox.disabled=f.rawOnly;checkbox.onchange=()=>{p.graphs.set(f.key+':raw',checkbox.checked);safeRun(()=>renderPanel(p));};label.append(checkbox,document.createTextNode(' Raw storage'));area.append(label);
 if(f.conversionError)area.append(el('div',f.conversionError,'error'));if(f.disabled)area.append(el('div',f.storageWarning||'Editing disabled by addressing/ID qualification','error'));
 const values=rawMode&&!f.mask?f.raw:f.values;const table=el('table'),thead=el('tr');thead.append(el('th',f.role));for(let c=0;c<f.cols;c++)thead.append(el('th',String(c)));table.append(thead);
 for(let r=0;r<f.rows;r++){const tr=el('tr');tr.append(el('th',String(r)));for(let c=0;c<f.cols;c++){const index=r*f.cols+c,td=el('td'),input=el('input');input.type='number';input.step='any';input.value=String(Number(values[index].toPrecision(9)));input.disabled=f.disabled;input.setAttribute('aria-label',`${p.item.title} ${f.role} row ${r} column ${c}`);const selectionKey=f.key+':'+index;if(f.values[index]!==f.originals[index])input.classList.add('modified');if(p.selected.has(selectionKey))input.classList.add('selected');input.onclick=e=>{if(e.ctrlKey||e.metaKey){e.preventDefault();if(p.selected.has(selectionKey)){p.selected.delete(selectionKey);input.classList.remove('selected');}else{p.selected.set(selectionKey,{key:f.key,index,current:values[index],mode:rawMode?'raw':'converted'});input.classList.add('selected');}}};input.onchange=()=>safeRun(async()=>{if(!input.value.trim())throw Error('Enter a value');try{await commit([{key:f.key,index,value:Number(input.value),mode:rawMode?'raw':'converted'}]);}catch(e){await refresh();throw e;}});td.append(input,el('small','was '+Number(f.originals[index].toPrecision(7))));tr.append(td);}table.append(tr);}area.append(table);
 if(f.rows*f.cols>1&& !['x','y'].includes(f.role)){const canvas=el('canvas');canvas.width=600;canvas.height=250;canvas.setAttribute('aria-label',f.rows>1&&f.cols>1?'Rotatable 3D surface; Shift-drag a point to edit':'Draggable 2D curve');area.append(canvas);graph(canvas,f,values,p,rawMode,{safeRun,commit,refresh});}
 }
 p.node.replaceChildren(...nodes);
}
for(const action of ['undo','redo'])$(action).onclick=()=>safeRun(async()=>{report(await api(action));await refresh();});
$('save').onclick=()=>safeRun(async()=>{const r=await api('save');download(unbase64(r.bin),r.name);report(r.receipt);});
$('receipt').onclick=()=>safeRun(async()=>download(JSON.stringify(await api('receipt'),null,2),'calibration-edit-receipt.json','application/json'));
async function sha(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');}
$('profile').onchange=()=>safeRun(async()=>{const file=$('profile').files[0];if(!file)return;const bytes=new Uint8Array(await file.arrayBuffer());if(await sha(bytes)!=='35e8457c60bc0fa19f170f80bad326f80d96a787a8ec0382dd9939aa9934189b')throw Error('Profile not the independently validated v37 profile; checksum plugin refused');profile=JSON.parse(new TextDecoder().decode(bytes));status('Validated ME7 SW0003 checksum profile loaded · exact original required');});
$('checksum').onclick=()=>safeRun(async()=>{if(!original||!profile)throw Error('Open BIN and import the validated v37 checksum profile first');if(await sha(original)!==profile.base_sha256)throw Error('Exact original SHA-256 required; checksum refused');const current=await api('save'),engine=ME75Checksum.create(profile,original),bytes=unbase64(current.bin),verification=engine.verify(bytes);if(verification.ok){status(`Checksum profile: ${verification.measured_checks} measured checks passed`);return;}const result=engine.repair(bytes);download(result.bytes,current.name.replace(/\.bin$/,'-checksummed.bin'));download(JSON.stringify({...current.receipt,checksum_recalculated:true,checksum_profile:profile.id,checksum_changes:result.changes,checksum_verification:result.after,output_sha256:await sha(result.bytes)},null,2),'checksum-edit-receipt.json','application/json');status(`Repaired separate copy · ${result.after.measured_checks} measured checks passed · no hardware/flash certification`);});
window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue='';}});

initializeAppearance({safeRun,refresh,panels});
