'use strict';
const $=id=>document.getElementById(id),token=document.querySelector('meta[name="ocs-token"]').content;
let definition=null, original=null, profile=null, changed=0, panels=new Map(), busy=Promise.resolve();
const windows=createWindowManager({host:$('panels'),panels,render:()=>safeRun(refresh),onActive:()=>updateCommandStates()});
const preferences={originals:true,heatmap:false,reverseRows:false,reverseColumns:false};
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
 windows.closeAll();definition=result;original=bytes;panels.clear();windows.setScope(result.sha256);$('panels').replaceChildren();$('search').value='';
 $('notice').textContent=result.title+' · '+result.items.length+' parameters · '+b.name+' ('+bytes.length.toLocaleString()+' bytes)\n'+result.warnings.join('\n');
 changed=0;renderTree();report(await api('receipt'));updateCommandStates();
 const firstCategory=$('tree').querySelector('details');if(firstCategory)firstCategory.open=true;
}
initializeFileWorkflow({document,enqueue:safeRun,load:loadWorkspace,onError:message=>status('Open failed · '+message),confirmReplace:()=>!changed||confirm('Discard unsaved edits and open the selected files?')});
function renderTree(){if(!definition)return;const query=$('search').value.toLowerCase(),groups=new Map();for(const item of definition.items){if(![item.title,item.description,...item.categories].join(' ').toLowerCase().includes(query))continue;for(const name of [...new Set(item.categories.length?item.categories:['Uncategorized'])]){if(!groups.has(name))groups.set(name,[]);groups.get(name).push(item);}}
 const fragment=document.createDocumentFragment();for(const [name,items]of [...groups].sort((a,b)=>a[0].localeCompare(b[0]))){const d=el('details'),s=el('summary',name+' · '+items.length);d.open=!!query;d.append(s);for(const item of items){const b=el('button',item.title,'tree-item');b.dataset.kind=item.kind;b.onclick=()=>safeRun(()=>openPanel(item));d.append(b);}fragment.append(d);}$('tree').replaceChildren(fragment);}
$('search').oninput=renderTree;
async function openPanel(item){
 if(panels.has(item.id)){const existing=panels.get(item.id);if(existing.mode==='minimized')windows.setMode(existing,'normal');windows.activate(existing);return;}
 const p={item,node:el('section',undefined,'panel'),selected:new Map(),graphs:new Map(),fields:new Map(),showGraph:false};
 panels.set(item.id,p);$('panels').append(p.node);windows.register(p);await renderPanel(p);
}
async function refresh(){for(const p of panels.values())await renderPanel(p);}
async function commit(changes){const receipt=await api('edit',{changes});report(receipt);await refresh();}
async function renderPanel(p){
 const head=el('h2',p.item.title),controls=el('span',undefined,'window-controls');
 for(const [action,label,symbol]of [['minimize','Minimize','_'],['maximize','Maximize / restore','□'],['close','Close','×']]){
  const button=el('button',symbol);button.title=label+' '+p.item.title;button.setAttribute('aria-label',label+' '+p.item.title);button.dataset.windowAction=action;
  if(action==='maximize')button.setAttribute('aria-pressed',String(p.mode==='maximized'));
  button.onclick=()=>action==='close'?windows.close(p):windows.setMode(p,action==='minimize'?'minimized':p.mode==='maximized'?'normal':'maximized');controls.append(button);
 }
 head.append(controls);
 const meta=el('div',p.item.kind+' · definition ID '+p.item.sourceId,'meta'),desc=el('details',undefined,'description');
 desc.append(el('summary','Description / confidence / FR modules'),el('div',p.item.description));
 const tools=el('div',undefined,'tools'),value=el('input');value.type='number';value.step='any';value.placeholder='Value';value.setAttribute('aria-label','Bulk edit value');tools.append(value);
 const graphButton=el('button',p.showGraph?'Show table':'Show graph');graphButton.onclick=()=>{p.showGraph=!p.showGraph;safeRun(()=>renderPanel(p));};tools.append(graphButton);
 p.fields.clear();
 for(const [name,op]of [['Set selected','set'],['Add to selected','add'],['Scale selected','scale']]){const b=el('button',name);b.onclick=()=>safeRun(async()=>{if(!p.selected.size)throw Error('Select cells with Ctrl/Cmd-click first');if(!value.value.trim())throw Error('Enter a bulk value');const changes=[];for(const {key,index,current,mode}of p.selected.values())changes.push({key,index,value:op==='set'?Number(value.value):op==='add'?current+Number(value.value):current*Number(value.value),mode});p.selected.clear();await commit(changes);});tools.append(b);}tools.append(el('small','Ctrl/Cmd-click cells to select · graph drag edits · Shift-drag surface point'));
 const nodes=[head,meta,desc,tools];for(const warning of p.item.warnings)nodes.push(el('div',warning,'error'));
 for(const descriptor of [...p.item.fields].sort((a,b)=>(a.role==='z'?-1:0)-(b.role==='z'?-1:0))){const area=el('div',undefined,'field');nodes.push(area);if(descriptor.error){area.append(el('div',descriptor.role+': '+descriptor.error+(descriptor.labels?.length?' · labels: '+descriptor.labels.join(', '):''),'error'));continue;}
 let f;try{f=await api('read',{key:descriptor.key});}catch(e){area.append(el('div',descriptor.role+': '+e.message,'error'));continue;}
 const rawMode=f.rawOnly || !!p.graphs.get(f.key+':raw');const line=el('h3',`${f.role.toUpperCase()} · ${f.rows} × ${f.cols} · ${f.units||'unitless'} · 0x${f.address.toString(16)} · ${f.bits} bit · ${f.equation}`);area.append(line);
 const label=el('label'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=rawMode;checkbox.disabled=f.rawOnly;checkbox.onchange=()=>{p.graphs.set(f.key+':raw',checkbox.checked);safeRun(()=>renderPanel(p));};label.append(checkbox,document.createTextNode(' Raw storage'));area.append(label);
 if(f.conversionError)area.append(el('div',f.conversionError,'error'));if(f.disabled)area.append(el('div',f.storageWarning||'Editing disabled by addressing/ID qualification','error'));
 p.fields.set(f.key,{...f,mode:rawMode?'raw':'converted'});
 const values=rawMode&&!f.mask?f.raw:f.values;
 for(const entry of p.selected.values())if(entry.key===f.key){entry.current=values[entry.index];entry.mode=rawMode?'raw':'converted';}
 const table=el('table'),thead=el('tr');thead.append(el('th',f.role));const colOrder=Array.from({length:f.cols},(_,i)=>i);if(preferences.reverseColumns)colOrder.reverse();for(const c of colOrder)thead.append(el('th',String(c)));table.append(thead);
 const rowOrder=Array.from({length:f.rows},(_,i)=>i);if(preferences.reverseRows)rowOrder.reverse();const low=Math.min(...values),high=Math.max(...values);for(const r of rowOrder){const tr=el('tr');tr.append(el('th',String(r)));for(const c of colOrder){const index=r*f.cols+c,td=el('td'),input=el('input');input.type='number';input.step='any';input.value=String(Number(values[index].toPrecision(9)));input.disabled=f.disabled;input.setAttribute('aria-label',`${p.item.title} ${f.role} row ${r} column ${c}`);const selectionKey=f.key+':'+index;if(f.values[index]!==f.originals[index])input.classList.add('modified');if(p.selected.has(selectionKey))input.classList.add('selected');if(preferences.heatmap){const fraction=(values[index]-low)/(high-low||1);input.style.backgroundColor=`hsl(${220-fraction*220} 65% 85%)`;input.style.color='#111';}
 input.onclick=e=>{
  if(e.shiftKey&&p.anchor?.key===f.key){
   if(!e.ctrlKey&&!e.metaKey)p.selected.clear();
   for(const i of TableTools.range(p.anchor.index,index,f.cols))p.selected.set(f.key+':'+i,{key:f.key,index:i,current:values[i],mode:rawMode?'raw':'converted'});
  }else{
   if(!e.ctrlKey&&!e.metaKey)p.selected.clear();
   if(p.selected.has(selectionKey)&&(e.ctrlKey||e.metaKey))p.selected.delete(selectionKey);
   else p.selected.set(selectionKey,{key:f.key,index,current:values[index],mode:rawMode?'raw':'converted'});
   p.anchor={key:f.key,index};
  }
  for(const cell of p.node.querySelectorAll('[data-cell]'))cell.classList.toggle('selected',p.selected.has(cell.dataset.cell));
  updateCommandStates();status(`${p.item.title} · ${p.selected.size} selected · file 0x${(f.address).toString(16)} · ${f.units||'unitless'}`);
 };
 input.dataset.cell=selectionKey;
 input.onchange=()=>safeRun(async()=>{if(!input.value.trim())throw Error('Enter a value');try{await commit([{key:f.key,index,value:Number(input.value),mode:rawMode?'raw':'converted'}]);}catch(e){await refresh();throw e;}});td.append(input);if(f.comparison){const cmp=rawMode?f.comparison.raw[index]:f.comparison.values[index];td.append(el('small','cmp '+Number(cmp.toPrecision(7))+' · Δ '+Number((values[index]-cmp).toPrecision(7))));}if(preferences.originals)td.append(el('small','was '+Number(f.originals[index].toPrecision(7))));tr.append(td);}table.append(tr);}table.hidden=p.showGraph&&f.role==='z';area.append(table);
 if(p.showGraph&&f.rows*f.cols>1&& !['x','y'].includes(f.role)){const canvas=el('canvas');canvas.width=600;canvas.height=250;canvas.setAttribute('aria-label',f.rows>1&&f.cols>1?'Rotatable 3D surface; Shift-drag a point to edit':'Draggable 2D curve');area.append(canvas);graph(canvas,f,values,p,rawMode,{safeRun,commit,refresh});}
 }
 const content=el('div',undefined,'editor-content');content.append(...nodes.slice(1));p.node.replaceChildren(head,content);windows.bind(p,head);updateCommandStates();
}
for(const action of ['undo','redo'])$(action).onclick=()=>safeRun(async()=>{report(await api(action));await refresh();});
$('save').onclick=()=>safeRun(async()=>{const r=await api('save');download(unbase64(r.bin),r.name);report(r.receipt);});
$('receipt').onclick=()=>safeRun(async()=>download(JSON.stringify(await api('receipt'),null,2),'calibration-edit-receipt.json','application/json'));
async function sha(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');}
$('profile').onchange=()=>safeRun(async()=>{const file=$('profile').files[0];if(!file)return;const bytes=new Uint8Array(await file.arrayBuffer());if(await sha(bytes)!=='35e8457c60bc0fa19f170f80bad326f80d96a787a8ec0382dd9939aa9934189b')throw Error('Profile not the independently validated v37 profile; checksum plugin refused');profile=JSON.parse(new TextDecoder().decode(bytes));status('Validated ME7 SW0003 checksum profile loaded · exact original required');});
$('checksum').onclick=()=>safeRun(async()=>{if(!original||!profile)throw Error('Open BIN and import the validated v37 checksum profile first');if(await sha(original)!==profile.base_sha256)throw Error('Exact original SHA-256 required; checksum refused');const current=await api('save'),engine=ME75Checksum.create(profile,original),bytes=unbase64(current.bin),verification=engine.verify(bytes);if(verification.ok){status(`Checksum profile: ${verification.measured_checks} measured checks passed`);return;}const result=engine.repair(bytes);download(result.bytes,current.name.replace(/\.bin$/,'-checksummed.bin'));download(JSON.stringify({...current.receipt,checksum_recalculated:true,checksum_profile:profile.id,checksum_changes:result.changes,checksum_verification:result.after,output_sha256:await sha(result.bytes)},null,2),'checksum-edit-receipt.json','application/json');status(`Repaired separate copy · ${result.after.measured_checks} measured checks passed · no hardware/flash certification`);});
window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue='';}});

initializeAppearance({safeRun,refresh,panels,windows});
initializeWorkbenchMenus();

function showTool(title,nodes){
 $('tool-title').textContent=title;$('tool-body').replaceChildren(...nodes);
 if(!$('tool-dialog').open)$('tool-dialog').showModal();
}
function activeSelection(){
 const panel=windows.activePanel();if(!panel)throw Error('Open a parameter editor first');
 const entries=[...panel.selected.values()];if(!entries.length)throw Error('Select cells in the active editor first');
 const keys=new Set(entries.map(e=>e.key));if(keys.size!==1)throw Error('Select cells from a single stored field');
 return {panel,entries,field:panel.fields.get(entries[0].key)};
}
function initializeWorkbenchMenus(){
 const action=(id,fn)=>$(id).onclick=()=>safeRun(fn);
 action('find-parameter',async()=>$('search').focus());
 action('toggle-graph',async()=>{const p=windows.activePanel();if(!p)throw Error('Open a parameter editor first');p.showGraph=!p.showGraph;await renderPanel(p);});
 action('select-all-cells',async()=>{
  const p=windows.activePanel();if(!p)throw Error('Open an editor first');
  const f=[...p.fields.values()].find(f=>f.role==='z')||[...p.fields.values()][0];if(!f)throw Error('No readable storage');
  p.selected.clear();for(let index=0;index<f.rows*f.cols;index++)p.selected.set(f.key+':'+index,{key:f.key,index,current:f.mode==='raw'?f.raw[index]:f.values[index],mode:f.mode});
  await renderPanel(p);
 });
 action('copy-cells',async()=>{
  const {entries,field}=activeSelection(),text=TableTools.tsv(entries,field.cols),box=el('textarea');box.value=text;box.readOnly=true;box.setAttribute('aria-label','Selected table values');
  showTool('Copy selected cells',[el('p','Select and copy this tab-separated grid with Ctrl/Cmd+C.'),box]);box.focus();box.select();
 });
 action('paste-cells',async()=>{
  const {entries,field}=activeSelection(),anchor=Math.min(...entries.map(e=>e.index)),box=el('textarea'),apply=el('button','Apply pasted grid');box.setAttribute('aria-label','Paste numeric grid');
  apply.onclick=()=>safeRun(async()=>{const changes=TableTools.paste(box.value,field,anchor,field.mode);await commit(changes);$('tool-dialog').close();});
  showTool('Paste table cells',[el('p','Paste a rectangular numeric grid here. It starts at the top-left selected cell and applies as one undoable transaction.'),box,apply]);box.focus();
 });
 action('revert-cells',async()=>{const {entries,field}=activeSelection();const changes=entries.map(e=>({key:e.key,index:e.index,value:field.originals[e.index],mode:'converted'}));if(field.rawOnly)throw Error('Raw-only fields cannot use converted revert');await commit(changes);});
 for(const name of Object.keys(preferences)){
  const control=$('pref-'+name);try{const saved=localStorage.getItem('ocs.pref.'+name);if(saved!==null)preferences[name]=saved==='true';}catch(_){}
  control.checked=preferences[name];control.onchange=()=>{preferences[name]=control.checked;try{localStorage.setItem('ocs.pref.'+name,String(control.checked));}catch(_){}safeRun(refresh);};
 }
 action('definition-info',async()=>{
  if(!definition)throw Error('Open an XDF and BIN first');
  showTool('Definition information',[el('h3',definition.title),el('p',definition.items.length+' parameter objects'),el('p','XDF SHA-256: '+definition.sha256),el('pre',definition.warnings.join('\n')||'No unsupported top-level constructs reported'),el('p','Storage support is separate from semantic verification. Descriptions retain their original confidence statements.')]);
 });
 action('item-summary',async()=>{
  if(!definition)throw Error('Open a workspace first');
  const quote=v=>{let text=String(v??'');if(/^[=+@\-\t\r]/.test(text))text="'"+text;return '"'+text.replaceAll('"','""')+'"';};const rows=[['Title','Kind','Definition ID','Categories','Stored fields','Description'],...definition.items.map(i=>[i.title,i.kind,i.sourceId,i.categories.join('; '),i.fields.filter(f=>!f.error).length,i.description])];
  download(rows.map(row=>row.map(quote).join(',')).join('\r\n'),'xdf-item-summary.csv','text/csv');
 });
 $('compare-file').onchange=()=>safeRun(async()=>{const f=$('compare-file').files[0];if(!f)return;const bytes=new Uint8Array(await f.arrayBuffer());const result=await api('compare',{bin:base64(bytes),name:f.name});status('Comparison loaded: '+result.name);await refresh();});
 action('clear-comparison',async()=>{await api('clear-compare');$('compare-file').value='';await refresh();status('Comparison removed');});
 action('difference-list',async()=>{
  const diff=await api('diff'),text=['Address     Baseline  Working',...diff.rows.map(r=>'0x'+r.address.toString(16).padStart(6,'0')+'     '+r.baseline.toString(16).padStart(2,'0')+'        '+r.working.toString(16).padStart(2,'0'))].join('\n');
  showTool('BIN differences',[el('p',diff.total+' changed bytes compared with '+diff.baseline+(diff.truncated?' · first 2,000 shown':'')),el('pre',text)]);
 });
 action('hex-viewer',async()=>{
  const address=el('input'),go=el('button','Go to address'),view=el('pre');address.value='0x0';address.setAttribute('aria-label','Hex viewer file address');
  const update=async()=>{const data=await api('hex',{address:address.value,count:256});view.textContent=Array.from({length:Math.ceil(data.working.length/16)},(_,r)=>{const start=r*16;return (data.address+start).toString(16).padStart(6,'0')+'  '+data.working.slice(start,start+16).map(v=>v.toString(16).padStart(2,'0')).join(' ');}).join('\n');};
  go.onclick=()=>safeRun(update);await update();showTool('Read-only BIN hex viewer',[el('p','File offsets; changes must be made through supported parameter storage.'),address,go,view]);
 });
 action('next-window',async()=>windows.next());
 action('restore-windows',async()=>{for(const p of panels.values())windows.setMode(p,'normal');});
 action('close-workspace',async()=>{
  if(changed&&!confirm('Discard unsaved edits and close this workspace?'))return;
  await api('close');windows.closeAll();definition=null;original=null;changed=0;$('tree').replaceChildren();$('notice').textContent='Workspace closed. Select an XDF and BIN, then Reload selected files.';status('Workspace closed');updateCommandStates();
 });
 action('feature-status',async()=>showTool('Feature status',[el('p','Implemented: generic XDF/BIN editing, draggable/resizable editor windows, per-item geometry memory, minimize/maximize/restore, tile/cascade, active-window list, selection/copy/paste/revert, external BIN comparison, byte differences, read-only hex view, display preferences, graphs, undo/redo and compatible-profile checksums.'),el('p','Not implemented: XDF authoring/writeback, table finder, native docking, multi-BIN stacking, acquisition/ADX dashboards, hardware emulation, PROM programming or flashing. This release does not claim full TunerPro parity.')]));
 document.addEventListener('keydown',event=>{
  const editable=event.target.matches('input,textarea,[contenteditable="true"]');let id;
  if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s')id='save';
  else if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='f')id='find-parameter';
  else if(event.ctrlKey&&event.key==='F6')id='next-window';
  else if(event.key==='F11')id='toggle-graph';
  else if(!editable&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='z')id=event.shiftKey?'redo':'undo';
  else if(!editable&&(event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='y')id='redo';
  if(id){event.preventDefault();$(id).click();}
  const openMenu=document.querySelector('.menubar > details[open]');
  if(openMenu&&['ArrowDown','ArrowUp','Home','End'].includes(event.key)){
   const buttons=[...openMenu.querySelectorAll('button:not(:disabled),input')];if(!buttons.length)return;event.preventDefault();const at=buttons.indexOf(document.activeElement),delta=event.key==='ArrowUp'?-1:1;buttons[event.key==='Home'?0:event.key==='End'?buttons.length-1:(at+delta+buttons.length)%buttons.length].focus();
  }
 });
}

function updateCommandStates(){
 const loaded=!!definition,panel=windows.activePanel(),selected=!!panel?.selected.size;
 for(const id of ['save','receipt','checksum','compare-file','close-workspace','definition-info','item-summary','clear-comparison','difference-list','hex-viewer'])$(id).disabled=!loaded;
 for(const id of ['toggle-graph','select-all-cells'])$(id).disabled=!panel;
 for(const id of ['copy-cells','paste-cells','revert-cells'])$(id).disabled=!selected;
 for(const button of document.querySelectorAll('[data-command]')){const target=$(button.dataset.command);button.disabled=target.disabled;}
}
updateCommandStates();
