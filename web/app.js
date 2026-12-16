'use strict';
const $=id=>document.getElementById(id),token=document.querySelector('meta[name="ocs-token"]').content;
let definition=null, original=null, profile=null, projectSession=null, changed=0, panels=new Map(), busy=Promise.resolve();
const windows=createWindowManager({host:$('panels'),panels,render:()=>safeRun(refresh),onActive:()=>updateCommandStates()});
const preferences={originals:true,heatmap:false,reverseRows:false,reverseColumns:false};
const status=text=>$('status').textContent=text;
function safeRun(fn){busy=busy.then(fn).catch(e=>{status('Error · '+e.message);if($('tool-dialog')?.open){$('tool-error').textContent=e.message;$('tool-error').hidden=false;}});return busy;}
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
async function loadWorkspace(x,b,project=null){
 status('Opening '+x.name+' + '+b.name+'…');
 const bytes=new Uint8Array(await b.arrayBuffer());
 if(!bytes.length || bytes.length>16*1024*1024)throw Error('BIN must be between 1 byte and 16 MiB');
 if(!x.size || x.size>32*1024*1024)throw Error('XDF must be between 1 byte and 32 MiB');
 const result=await api('open',{xdf:base64(new Uint8Array(await x.arrayBuffer())),bin:base64(bytes),name:b.name});
 if(projectSession) profile=null;
 projectSession=project;
 $('profile').disabled=!!project;
 if(project){profile=project.profile;annotateProject(result,project);}
 windows.closeAll();definition=result;original=bytes;panels.clear();windows.setScope(result.sha256);$('panels').replaceChildren();$('search').value='';$('map-filter').value='';
 $('notice').textContent=result.title+' · '+result.items.length+' parameters · '+b.name+' ('+bytes.length.toLocaleString()+' bytes)\n'+result.warnings.join('\n');
 changed=0;renderTree();report(await api('receipt'));updateCommandStates();
 const firstCategory=$('tree').querySelector('details');if(firstCategory)firstCategory.open=true;
 if(project)status('Project v'+project.revision+' · guarded profile loaded · '+project.note+' · 0 changed bytes');
}
initializeFileWorkflow({document,enqueue:safeRun,load:loadWorkspace,latest:fetchLatestProject,onError:message=>status('Open failed · '+message),confirmReplace:()=>!changed||confirm('Discard unsaved edits and open the selected files?')});
function renderTree(){if(!definition)return;const query=$('search').value.toLowerCase(),groups=new Map();
 if(ClassicDesk.enabled())return ClassicDesk.tree(definition.items,query);
 for(const item of definition.items){if(![item.title,item.description,...item.categories].join(' ').toLowerCase().includes(query))continue;for(const name of [...new Set(item.categories.length?item.categories:['Uncategorized'])]){if(!groups.has(name))groups.set(name,[]);groups.get(name).push(item);}}
 const fragment=document.createDocumentFragment();for(const [name,items]of [...groups].sort((a,b)=>a[0].localeCompare(b[0]))){const d=el('details'),s=el('summary',name+' · '+items.length);d.open=!!query;d.append(s);for(const item of items){const b=el('button',item.title,'tree-item');b.dataset.kind=item.kind;b.onclick=()=>safeRun(()=>openPanel(item));d.append(b);}fragment.append(d);}$('tree').replaceChildren(fragment);}
$('search').oninput=renderTree;
async function openPanel(item){
 if(panels.has(item.id)){const existing=panels.get(item.id);if(existing.mode==='minimized')windows.setMode(existing,'normal');windows.activate(existing);return;}
 const p={item,node:el('section',undefined,'panel'),selected:new Map(),graphs:new Map(),fields:new Map(),showGraph:false};
 panels.set(item.id,p);$('panels').append(p.node);windows.register(p);
 if(ClassicDesk.enabled()&&ClassicDesk.surface(StorageViews.payload(item))){
  p.showGraph=true;windows.setMode(p,'maximized');
 }
 await renderPanel(p);
}
async function refresh(){for(const p of panels.values())await renderPanel(p);}
async function commit(changes){const receipt=await api('edit',{changes});report(receipt);await refresh();}
async function renderPanel(p){
 if(p.utility)return renderHexWindow(p);
 const blue=ClassicDesk.enabled();
 p.graphObserver?.disconnect();p.graphObserver=null;
 p.redraw=null;p.hexBox=null;p.hexGrid=null;p.readout=null;
 const plot=el('div',undefined,'linked-plot');
 const graphVisible=p.showGraph||p.linked;
 const head=el('h2',p.item.title),controls=el('span',undefined,'window-controls');
 for(const [action,label,symbol]of [['minimize','Minimize','_'],['maximize','Maximize / restore','□'],['close','Close','×']]){
  const button=el('button',symbol);button.title=label+' '+p.item.title;button.setAttribute('aria-label',label+' '+p.item.title);button.dataset.windowAction=action;
  if(action==='maximize')button.setAttribute('aria-pressed',String(p.mode==='maximized'));
  button.onclick=()=>action==='close'?windows.close(p):windows.setMode(p,action==='minimize'?'minimized':p.mode==='maximized'?'normal':'maximized');controls.append(button);
 }
 head.append(controls);
 const meta=el('div',p.item.kind+' · definition ID '+p.item.sourceId,'meta'),desc=el('details',undefined,'description');
 desc.append(el('summary','Description / confidence / FR modules'),el('div',p.item.description));
 const hexButton=el('button','Hex dump');hexButton.onclick=()=>safeRun(()=>openHexWindow(p.item));
 const tools=el('div',undefined,'tools'),value=el('input');value.type='number';value.step='any';value.placeholder='Value';value.setAttribute('aria-label','Bulk edit value');tools.append(value,hexButton);
 const graphButton=el('button',p.showGraph?'Show table':'Show graph');graphButton.onclick=()=>{p.showGraph=!p.showGraph;safeRun(()=>renderPanel(p));};graphButton.hidden=!!p.linked;
 tools.append(graphButton);
 const linkButton=el('button',p.linked?'Unlink views':'Link views');
 linkButton.title='Show the table, graph and hex dump together';
 linkButton.setAttribute('aria-pressed',String(!!p.linked));
 linkButton.onclick=()=>safeRun(()=>toggleLinked(p));
 tools.append(linkButton);
 hexButton.hidden=!!p.linked;
 const toolboxButton=el('button','Table toolbox…');toolboxButton.onclick=()=>{windows.activate(p);$('table-toolbox').click();};tools.append(toolboxButton);
 p.fields.clear();
 for(const [name,op]of [['Set selected','set'],['Add to selected','add'],['Scale selected','scale']]){const b=el('button',name);b.onclick=()=>safeRun(async()=>{if(!p.selected.size)throw Error('Drag over cells or Shift-click to select first');if(!value.value.trim())throw Error('Enter a bulk value');const changes=[];for(const {key,index,current,mode}of p.selected.values())changes.push({key,index,value:op==='set'?Number(value.value):op==='add'?current+Number(value.value):current*Number(value.value),mode});await commit(changes);});tools.append(b);}tools.append(el('small','Drag or Shift-click a range · Ctrl/⌘-click toggles cells · Shift-drag selected surface points'));
 const nodes=[head,meta,desc,tools];for(const warning of p.item.warnings)nodes.push(el('div',warning,'error'));
 for(const descriptor of [...p.item.fields].sort((a,b)=>(a.role==='z'?-1:0)-(b.role==='z'?-1:0))){const area=el('div',undefined,'field');nodes.push(area);if(descriptor.error){area.append(el('div',descriptor.role+': '+descriptor.error+(descriptor.labels?.length?' · labels: '+descriptor.labels.join(', '):''),'error'));continue;}
 let f;try{f=await api('read',{key:descriptor.key,overlays:!!graphVisible});}catch(e){area.append(el('div',descriptor.role+': '+e.message,'error'));continue;}
 const rawMode=f.rawOnly || !!p.graphs.get(f.key+':raw');const line=el('h3',`${f.role.toUpperCase()} · ${f.rows} × ${f.cols} · ${f.units||'unitless'} · 0x${f.address.toString(16)} · ${f.bits} bit · ${f.equation}`);area.append(line);
 const label=el('label'),checkbox=el('input');checkbox.type='checkbox';checkbox.checked=rawMode;checkbox.disabled=f.rawOnly;checkbox.onchange=()=>{p.graphs.set(f.key+':raw',checkbox.checked);safeRun(()=>renderPanel(p));};label.append(checkbox,document.createTextNode(' Raw storage'));area.append(label);
 if(f.conversionError)area.append(el('div',f.conversionError,'error'));if(f.disabled)area.append(el('div',f.storageWarning||'Editing disabled by addressing/ID qualification','error'));
 p.fields.set(f.key,{...f,mode:rawMode?'raw':'converted'});
 const values=rawMode&&!f.mask?f.raw:f.values;
 if(f.comparison)area.append(el('small','Active comparison · slot '+f.comparison.slot+' · '+f.comparison.name));
 for(const entry of p.selected.values())if(entry.key===f.key){entry.current=values[entry.index];entry.mode=rawMode?'raw':'converted';}
 const table=el('table'),thead=el('tr'),allHeader=el('th',f.role);allHeader.tabIndex=0;allHeader.title='Select this entire field';const selectIndices=indices=>{p.selected.clear();for(const i of indices)p.selected.set(f.key+':'+i,{key:f.key,index:i,current:values[i],mode:rawMode?'raw':'converted'});p.anchor={key:f.key,index:indices[0]};setCursor(p,f,indices[0]);};allHeader.onclick=()=>selectIndices(Array.from({length:f.rows*f.cols},(_,i)=>i));thead.append(allHeader);const colOrder=Array.from({length:f.cols},(_,i)=>i);if(preferences.reverseColumns)colOrder.reverse();for(const c of colOrder){const header=el('th',String(c));header.title='Select column '+c;header.tabIndex=0;header.onclick=()=>selectIndices(Array.from({length:f.rows},(_,r)=>r*f.cols+c));thead.append(header);}table.append(thead);
 const rowOrder=Array.from({length:f.rows},(_,i)=>i);if(preferences.reverseRows)rowOrder.reverse();const low=Math.min(...values),high=Math.max(...values);for(const r of rowOrder){const tr=el('tr');const rowHeader=el('th',String(r));rowHeader.title='Select row '+r;rowHeader.tabIndex=0;rowHeader.onclick=()=>selectIndices(Array.from({length:f.cols},(_,c)=>r*f.cols+c));tr.append(rowHeader);for(const c of colOrder){const index=r*f.cols+c,td=el('td'),input=el('input');input.type='number';input.step='any';input.value=String(Number(values[index].toPrecision(9)));input.disabled=f.disabled;input.setAttribute('aria-label',`${p.item.title} ${f.role} row ${r} column ${c}`);const selectionKey=f.key+':'+index;if(f.values[index]!==f.originals[index])input.classList.add('modified');if(p.selected.has(selectionKey))input.classList.add('selected');if(preferences.heatmap){const fraction=(values[index]-low)/(high-low||1);input.style.backgroundColor=`hsl(${220-fraction*220} 65% 85%)`;input.style.color='#111';}
 input.onclick=e=>{
  const start=e.shiftKey&&p.anchor?.key===f.key?p.anchor.index:index;
  selectGroup(p,p.fields.get(f.key),TableTools.range(start,index,f.cols),start,index,e,false);
 };
 input.dataset.cell=selectionKey;
 td.dataset.index=index;
 td.onclick=e=>{if(e.target!==input)input.onclick(e);};
 input.oncontextmenu=event=>{event.preventDefault();windows.activate(p);if(!p.selected.has(selectionKey))input.onclick({});openCellContextMenu(event.clientX,event.clientY);};
 input.onkeydown=event=>{
  if(event.key==='F2'){event.preventDefault();input.select();return;}
  if(event.altKey||event.ctrlKey||event.metaKey||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End','Enter'].includes(event.key))return;
  event.preventDefault();const next=TableToolbox.navigate(index,event.key,f.rows,f.cols,preferences.reverseRows,preferences.reverseColumns);
  const target=[...p.node.querySelectorAll('[data-cell]')].find(cell=>cell.dataset.cell===f.key+':'+next);
  if(target){p.pendingFocus={key:f.key,index:next};target.onclick({shiftKey:event.shiftKey});target.focus();target.select();}
 };
 input.oncopy=event=>{
  if(!p.selected.has(selectionKey)||!event.clipboardData)return;
  try{const entries=[...p.selected.values()];if(entries.some(e=>e.key!==f.key))throw Error('Select a single field');event.clipboardData.setData('text/plain',TableTools.tsv(entries,f.cols));event.preventDefault();status('Copied '+entries.length+' cells');}catch(error){event.preventDefault();status('Copy refused · '+error.message);}
 };
 input.onpaste=event=>{
  if(!event.clipboardData)return;event.preventDefault();const text=event.clipboardData.getData('text/plain');
  safeRun(async()=>{const latest=p.fields.get(f.key),indices=[...p.selected.values()].filter(e=>e.key===f.key).map(e=>e.index),anchor=indices.length?Math.min(...indices):index;await previewChanges('Paste table cells',TableTools.paste(text,latest,anchor,latest.mode));});
 };

 input.onchange=()=>{
  if(p.cursor?.key!==f.key||p.cursor.index!==index)pickCell(p,f,index);
  return safeRun(async()=>{if(!input.value.trim())throw Error('Enter a value');try{await commit([{key:f.key,index,value:Number(input.value),mode:rawMode?'raw':'converted'}]);}catch(e){await refresh();throw e;}});};td.append(input);if(f.comparison){const cmp=rawMode&&!f.mask?f.comparison.raw[index]:f.comparison.values[index];td.append(el('small','cmp '+Number(cmp.toPrecision(7))+' · Δ '+Number((values[index]-cmp).toPrecision(7))));}if(preferences.originals)td.append(el('small','was '+Number(f.originals[index].toPrecision(7))));tr.append(td);}table.append(tr);}bindRangeDrag(table,'td[data-index]',n=>Number(n.dataset.index),
  (a,b)=>TableTools.range(a,b,f.cols),(a,b,e)=>{
   selectGroup(p,p.fields.get(f.key),TableTools.range(a,b,f.cols),a,b,e,false);
  });
 table.hidden=!p.linked&&p.showGraph&&f.role==='z';area.append(table);
 if(graphVisible&&f.rows*f.cols>1&&!['x','y'].includes(f.role)){
  const canvas=el('canvas');canvas.width=600;canvas.height=250;
  canvas.setAttribute('aria-label',f.rows>1&&f.cols>1&&!(blue&&p.slice&&!p.linked)?'3D surface. Box select or Alt-drag to select points. Shift-drag a selected point to move the group.':'Draggable 2D curve');
  (p.linked||blue?plot:area).append(canvas);
  p.redraw=graph(canvas,f,values,p,rawMode,{
   safeRun,commit,refresh,
   onSelect:index=>pickCell(p,f,index),
   onBoxSelect:(indices,first,last)=>selectGroup(p,p.fields.get(f.key),indices,first,last,{},true)
  });
 }
 }
 const content=el('div',undefined,'editor-content');
 const payload=p.fields.get(StorageViews.payload(p.item)?.key);
 linkButton.disabled=!p.linked&&(!payload||payload.rows*payload.cols<2||payload.role!=='z');
 if(p.linked&&payload){
  content.classList.add('linked-content');
  const panes=el('div',undefined,'linked-panes'),tables=el('div',undefined,'linked-tables');
  p.readout=el('output',undefined,'linked-readout');
  p.hexBox=el('div',undefined,'linked-hex');
  p.hexNote=el('div','Hex dump · read-only','linked-note');
  p.owned=StorageViews.bytes(p.item);
  tables.append(...nodes.slice(4));
  panes.append(tables,plot,p.hexBox);
  content.append(tools,p.readout,panes);
  tables.append(meta,desc);
  if(!p.cursor||!p.fields.has(p.cursor.key))pickCell(p,payload,0);
 }else if(blue&&p.redraw&&payload){
  content.classList.add('classic-graph');
  const info=el('details',undefined,'map-info');
  const warningCount=p.item.warnings.length+nodes.slice(4).reduce((n,node)=>n+node.querySelectorAll('.error').length,0);
  info.append(el('summary','Properties, axes and raw storage'+(payload.disabled?' · Editing disabled':'')+(warningCount?' · '+warningCount+' warnings':'')),meta,desc,...nodes.slice(4));
  p.readout=el('output',undefined,'map-cursor');
  content.append(tools,plot,info);
 }else content.append(...nodes.slice(1));
 p.node.replaceChildren(head,content);
 if(blue){
  const tabs=ClassicDesk.tabs(p,payload);
  if(p.readout&&!p.linked){tabs.insertBefore(p.readout,tabs.lastElementChild);paintCursor(p,false);}
  p.node.append(tabs);
 }
 windows.bind(p,head);updateCommandStates();
 if(p.linked&&payload){paintCursor(p,true);await syncLinkedHex(p);}
 if(p.pendingFocus){const desired=p.pendingFocus;p.pendingFocus=null;const target=[...p.node.querySelectorAll('[data-cell]')].find(cell=>cell.dataset.cell===desired.key+':'+desired.index);if(target){target.focus();target.select();}}
}
for(const action of ['undo','redo'])$(action).onclick=()=>safeRun(async()=>{report(await api(action));await refresh();});
$('save').onclick=()=>safeRun(async()=>{const r=await api('save');download(unbase64(r.bin),r.name);report(r.receipt);});
$('receipt').onclick=()=>safeRun(async()=>download(JSON.stringify(await api('receipt'),null,2),'calibration-edit-receipt.json','application/json'));
async function sha(bytes){return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');}
$('profile').onchange=()=>safeRun(async()=>{if(projectSession)throw Error('The project already has a validated profile. Open files manually for a different profile.');const file=$('profile').files[0];if(!file)return;const bytes=new Uint8Array(await file.arrayBuffer());if(await sha(bytes)!=='35e8457c60bc0fa19f170f80bad326f80d96a787a8ec0382dd9939aa9934189b')throw Error('Profile not the independently validated v37 profile; checksum plugin refused');profile=JSON.parse(new TextDecoder().decode(bytes));status('Validated ME7 SW0003 checksum profile loaded · exact original required');});
$('checksum').onclick=()=>safeRun(async()=>{if(!original||!profile)throw Error('Open BIN and import the validated v37 checksum profile first');if(await sha(original)!==profile.base_sha256)throw Error('Exact original SHA-256 required; checksum refused');const current=await api('save'),engine=projectSession?.engine||ME75Checksum.create(profile,original),bytes=unbase64(current.bin),verification=engine.verify(bytes);if(verification.ok){status(`Checksum profile: ${verification.measured_checks} measured checks passed`);return;}const result=engine.repair(bytes);download(result.bytes,current.name.replace(/\.bin$/,'-checksummed.bin'));download(JSON.stringify({...current.receipt,checksum_recalculated:true,checksum_profile:profile.id,checksum_changes:result.changes,checksum_verification:result.after,output_sha256:await sha(result.bytes)},null,2),'checksum-edit-receipt.json','application/json');status(`Repaired separate copy · ${result.after.measured_checks} measured checks passed · no hardware/flash certification`);});
window.addEventListener('beforeunload',e=>{if(changed){e.preventDefault();e.returnValue='';}});

ClassicDesk.init();
initializeAppearance({safeRun,refresh:async()=>{ClassicDesk.appearance();renderTree();await refresh();updateCommandStates();},panels,windows});
ClassicDesk.appearance();
initializeWorkbenchMenus();

function showTool(title,nodes){
 $('tool-error').hidden=true;$('tool-title').textContent=title;$('tool-body').replaceChildren(...nodes);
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
 action('export-layout',async()=>{if(!definition)throw Error('Open XDF and BIN first');const layout=WorkspaceLayout.capture(definition,panels,windows.activePanel());download(JSON.stringify(layout,null,2),'workspace.ocs-layout.json','application/json');});
 action('import-layout',async()=>{
  if(!definition)throw Error('Open XDF and BIN first');
  const input=el('input'),box=el('textarea'),apply=el('button','Restore layout');input.type='file';input.accept='.json';input.setAttribute('aria-label','Choose workspace layout');box.setAttribute('aria-label','Workspace layout JSON');
  input.onchange=()=>safeRun(async()=>{const file=input.files[0];if(!file)return;if(file.size>1024*1024)throw Error('Layout exceeds 1 MiB');box.value=await file.text();});
  apply.onclick=()=>safeRun(async()=>{const layout=WorkspaceLayout.parse(box.value,definition);if(!confirm('Replace the open editor arrangement? Your BIN edits and undo history will be preserved.'))return;
   windows.closeAll();for(const entry of layout.windows){await openPanel(definition.items.find(i=>i.id===entry.id));const p=panels.get(entry.id);p.showGraph=entry.showGraph;p.linked=entry.linked;p.graphs=new Map(entry.graphs.map(g=>[g.key,{angle:g.angle,tilt:g.tilt,zoom:g.zoom,original:g.original,comparison:g.comparison,allComparisons:g.allComparisons,hiddenSlots:g.hiddenSlots}]));windows.setRect(p,entry.rect);windows.setMode(p,entry.mode);await renderPanel(p);}
   if(layout.active!==null)windows.activate(panels.get(layout.active));$('tool-dialog').close();report(await api('receipt'));
  });
  showTool('Restore workspace layout',[el('p','Choose a saved layout or paste its JSON. The exact XDF must already be loaded. Layouts contain presentation settings only; raw mode, cell selection and calibration bytes are not restored.'),input,box,apply]);
 });
 action('inspect-ols',async()=>{
  const input=el('input'),result=el('div');input.type='file';input.accept='.ols';input.setAttribute('aria-label','Choose WinOLS project for read-only inspection');
  input.onchange=()=>safeRun(async()=>{const file=input.files[0];if(!file)return;if(!file.size||file.size>32*1024*1024)throw Error('Project inspection requires 1 byte to 32 MiB');const data=await api('inspect-ols',{project:base64(new Uint8Array(await file.arrayBuffer()))});result.replaceChildren(el('p',file.name+' · '+data.size+' bytes · SHA-256 '+data.sha256),el('p',data.warning),el('p',data.candidate_count+' candidate symbols'+(data.truncated?' · first 200 shown':'')),el('pre',data.candidate_symbols.map(c=>c.symbol+' · container offset 0x'+c.container_offset.toString(16)).join('\n')));});
  showTool('WinOLS project inspection (experimental)',[el('p','This does not open a WinOLS project as an editable calibration. Select a local .ols file to inspect bounded candidate metadata; no firmware or map definitions are imported. Your current XDF/BIN session stays intact.'),input,result]);
 });
 action('find-parameter',async()=>$('search').focus());
 action('table-toolbox',async()=>showTableToolbox());
 for(const [id,operation]of [['interpolate-x','interpolate-x'],['interpolate-y','interpolate-y'],['interpolate-xy','interpolate-xy'],['smooth-cells','smooth']])action(id,async()=>{const {entries,field}=activeSelection();await previewChanges(operation==='smooth'?'Smooth selection (strength 0.5)':operation,TableToolbox.transform(field,entries,operation,0.5));});
 for(const [id,axis]of [['select-row','row'],['select-column','column']])action(id,async()=>{
  const {panel,field,entries}=activeSelection(),index=panel.anchor?.key===field.key?panel.anchor.index:entries[0].index,r=Math.floor(index/field.cols),c=index%field.cols;
  const indices=axis==='row'?Array.from({length:field.cols},(_,i)=>r*field.cols+i):Array.from({length:field.rows},(_,i)=>i*field.cols+c);
  panel.selected.clear();const values=TableToolbox.values(field);for(const i of indices)panel.selected.set(field.key+':'+i,{key:field.key,index:i,current:values[i],mode:field.mode});panel.anchor={key:field.key,index:indices[0]};setCursor(panel,field,indices[0]);await renderPanel(panel);
 });
 action('toggle-graph',async()=>{const p=windows.activePanel();if(!p)throw Error('Open a parameter editor first');if(p.linked)return toggleLinked(p);p.showGraph=!p.showGraph;await renderPanel(p);});
 action('select-all-cells',async()=>{
  const p=windows.activePanel();if(!p)throw Error('Open an editor first');
  const f=[...p.fields.values()].find(f=>f.role==='z')||[...p.fields.values()][0];if(!f)throw Error('No readable storage');
  p.selected.clear();for(let index=0;index<f.rows*f.cols;index++)p.selected.set(f.key+':'+index,{key:f.key,index,current:f.mode==='raw'?f.raw[index]:f.values[index],mode:f.mode});
  p.anchor={key:f.key,index:0};setCursor(p,f,0);await renderPanel(p);
 });
 action('copy-cells',async()=>{
  const {entries,field}=activeSelection(),text=TableTools.tsv(entries,field.cols),box=el('textarea');box.value=text;box.readOnly=true;box.setAttribute('aria-label','Selected table values');
  showTool('Copy selected cells',[el('p','Select and copy this tab-separated grid with Ctrl/Cmd+C.'),box]);box.focus();box.select();
 });
 action('paste-cells',async()=>{
  const {entries,field}=activeSelection(),anchor=Math.min(...entries.map(e=>e.index)),box=el('textarea'),apply=el('button','Apply pasted grid');box.setAttribute('aria-label','Paste numeric grid');
  apply.onclick=()=>safeRun(async()=>{const changes=TableTools.paste(box.value,field,anchor,field.mode);await previewChanges('Paste table cells',changes);});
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
 action('comparison-slots',async()=>{
  const info=await api('comparisons'),nodes=[el('p','Four same-size BIN slots. The active slot supplies table comparisons, graph overlays, copy-from-comparison and byte differences. Loading a slot activates it; removing the active slot selects the lowest remaining slot. No working bytes or undo history are changed.')];
  for(let slot=1;slot<=4;slot++){
   const current=info.slots.find(s=>s.slot===slot),row=el('div'),input=el('input'),select=el('button','Activate slot '+slot),remove=el('button','Remove slot '+slot);input.type='file';input.accept='.bin';input.setAttribute('aria-label','Load comparison slot '+slot);
   row.append(el('p','Slot '+slot+(info.active===slot?' (active)':'')+' · '+(current?current.name:'empty')),input,select,remove);select.disabled=remove.disabled=!current;
   input.onchange=()=>safeRun(async()=>{const file=input.files[0];if(!file)return;if(file.size!==original.length)throw Error('Comparison BIN must have the same length as the working BIN');await api('compare',{slot,bin:base64(new Uint8Array(await file.arrayBuffer())),name:file.name});await refresh();$('comparison-slots').click();});
   select.onclick=()=>safeRun(async()=>{await api('select-compare',{slot});await refresh();$('comparison-slots').click();});
   remove.onclick=()=>safeRun(async()=>{await api('clear-compare',{slot});await refresh();$('comparison-slots').click();});nodes.push(row);
  }
  showTool('Comparison slots',nodes);
 });
 action('clear-comparison',async()=>{await api('clear-compare');$('compare-file').value='';await refresh();status('Comparison removed');});
 action('difference-list',async()=>{
  const start=el('input'),end=el('input'),go=el('button','Filter / refresh'),previous=el('button','Previous page'),next=el('button','Next page'),summary=el('p'),rows=el('div'),downloadPage=el('button','Download page CSV');
  start.value='0x0';end.value='0x'+original.length.toString(16);start.setAttribute('aria-label','Difference start file address');end.setAttribute('aria-label','Difference end file address (exclusive)');let offset=0,current=null;
  const update=async()=>{const diff=await api('diff',{start:start.value,end:end.value,offset,limit:100});current=diff;summary.textContent=diff.total+' differing bytes · '+diff.baseline+' · showing '+(diff.rows.length?offset+1:0)+'–'+(offset+diff.rows.length);previous.disabled=offset===0;next.disabled=diff.next_offset===null;downloadPage.disabled=!diff.rows.length;
   const table=el('table'),header=el('tr');for(const label of ['File address','Baseline hex','Working hex','Inspect'])header.append(el('th',label));table.append(header);
   for(const row of diff.rows){const tr=el('tr'),inspect=el('button','Inspect 0x'+row.address.toString(16));inspect.onclick=()=>safeRun(()=>showHex(row.address));for(const v of ['0x'+row.address.toString(16).padStart(6,'0'),row.baseline.toString(16).padStart(2,'0'),row.working.toString(16).padStart(2,'0')])tr.append(el('td',v));const cell=el('td');cell.append(inspect);tr.append(cell);table.append(tr);}rows.replaceChildren(table);
  };
  go.onclick=()=>safeRun(async()=>{offset=0;await update();});previous.onclick=()=>safeRun(async()=>{offset=Math.max(0,offset-100);await update();});next.onclick=()=>safeRun(async()=>{if(current?.next_offset!==null){offset=current.next_offset;await update();}});
  downloadPage.onclick=()=>{if(current)download(['file_address,baseline_hex,working_hex',...current.rows.map(r=>['0x'+r.address.toString(16),r.baseline.toString(16).padStart(2,'0'),r.working.toString(16).padStart(2,'0')].join(','))].join('\n'),'bin-differences-page.csv','text/csv');};
  await update();showTool('BIN differences',[el('p','Read-only comparison with the active BIN slot, or the opened original. File-address range uses decimal or 0x hex; end is exclusive. Pages contain 100 differing bytes. CSV exports the displayed page only.'),start,end,go,previous,next,downloadPage,summary,rows]);
 });
 action('hex-viewer',async()=>openHexWindow(windows.activePanel()?.utility?null:windows.activePanel()?.item));
 action('next-window',async()=>windows.next());
 action('restore-windows',async()=>{for(const p of panels.values())windows.setMode(p,'normal');});
 action('close-workspace',async()=>{
  if(changed&&!confirm('Discard unsaved edits and close this workspace?'))return;
  await api('close');windows.closeAll();definition=null;original=null;changed=0;if(projectSession)profile=null;projectSession=null;$('profile').disabled=false;$('tree').replaceChildren();$('notice').textContent='Workspace closed. Select an XDF and BIN, then Reload selected files.';status('Workspace closed');updateCommandStates();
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
 const loaded=!!definition,active=windows.activePanel(),panel=active?.utility?null:active,selected=!!panel?.selected.size;
 for(const id of ['comparison-slots','export-layout','import-layout','save','receipt','checksum','compare-file','close-workspace','definition-info','item-summary','clear-comparison','difference-list','hex-viewer'])$(id).disabled=!loaded;
 for(const id of ['toggle-graph','select-all-cells'])$(id).disabled=!panel;
 for(const id of ['copy-cells','paste-cells','revert-cells','select-row','select-column','table-toolbox','interpolate-x','interpolate-y','interpolate-xy','smooth-cells'])$(id).disabled=!selected;
 ClassicDesk.sync(panel);
 for(const button of document.querySelectorAll('[data-command]')){const target=$(button.dataset.command);button.disabled=target.disabled;}
}
updateCommandStates();

async function previewChanges(title,changes){
 const result=await api('preview',{changes});
 const summary=el('p',result.cell_count+' selected cells · '+result.changed_bytes+' bytes would change. Nothing has been applied.');
 const table=el('table'),header=el('tr');for(const label of ['Cell','Before','Requested','Stored after rounding'])header.append(el('th',label));table.append(header);
 for(const cell of result.cells){const row=el('tr');for(const value of [cell.index,cell.before,cell.requested,cell.stored])row.append(el('td',String(value)));table.append(row);}
 const apply=el('button','Apply as one undoable edit');apply.disabled=result.changed_bytes===0;
 apply.onclick=()=>safeRun(async()=>{const receipt=await api('apply-preview',{token:result.token});report(receipt);await refresh();$('tool-dialog').close();});
 showTool('Preview: '+title,[summary,el('p','Stored values include representation rounding. No safe tuning range is implied. If the workspace changes, this preview must be regenerated.'),table,...(result.truncated?[el('p','First 200 cells shown; all selected cells are validated.')]:[]),apply]);
}
function showTableToolbox(){
 const {entries,field}=activeSelection(),operation=el('select'),operand=el('input'),preview=el('button','Preview operation');
 operation.setAttribute('aria-label','Table operation');operand.type='number';operand.step='any';operand.value='1';operand.setAttribute('aria-label','Operation amount or smoothing strength');
 const options=[['add','Add / offset'],['set','Set value'],['multiply','Multiply'],['divide','Divide'],['percent','Percentage change'],['interpolate-x','Interpolate X (columns)'],['interpolate-y','Interpolate Y (rows)'],['interpolate-xy','Bilinear X/Y interpolation'],['smooth','Smooth interior (strength 0–1)'],['copy-compare','Copy values from comparison']];
 for(const [value,label]of options){const option=el('option',label);option.value=value;operation.append(option);}
 operation.onchange=()=>{const op=operation.value;operand.disabled=op.startsWith('interpolate')||op==='copy-compare';if(op==='smooth')operand.value='0.5';};
 preview.onclick=()=>safeRun(async()=>{if(!operand.disabled&&!operand.value.trim())throw Error('Enter an amount');await previewChanges(options.find(x=>x[0]===operation.value)[1],TableToolbox.transform(field,entries,operation.value,Number(operand.value)));});
 showTool('Table toolbox',[el('p',entries.length+' selected cells · '+field.role+' · '+field.mode+' values'),operation,operand,el('p','Interpolation uses equally spaced grid positions, not physical axis spacing. Smoothing uses a 3×3 snapshot average and preserves the selection boundary. Preview before applying.'),preview]);
}
function openCellContextMenu(x,y){
 document.getElementById('cell-context-menu')?.remove();const menu=el('div',undefined,'cell-context-menu');menu.id='cell-context-menu';menu.setAttribute('role','menu');
 for(const [label,id]of [['Table toolbox…','table-toolbox'],['Select entire field','select-all-cells'],['Select row','select-row'],['Select column','select-column'],['Copy selected cells…','copy-cells'],['Paste grid…','paste-cells'],['Interpolate X…','interpolate-x'],['Interpolate Y…','interpolate-y'],['Smooth selection…','smooth-cells'],['Revert to original','revert-cells']]){
  const button=el('button',label);button.setAttribute('role','menuitem');button.disabled=$(id).disabled;button.onclick=()=>{menu.remove();$(id).click();};menu.append(button);
 }
 document.body.append(menu);menu.style.left=Math.max(0,Math.min(x,window.innerWidth-menu.offsetWidth-5))+'px';menu.style.top=Math.max(0,Math.min(y,window.innerHeight-menu.offsetHeight-5))+'px';
 menu.querySelector('button')?.focus();const dismiss=event=>{if(!menu.contains(event.target)){menu.remove();document.removeEventListener('pointerdown',dismiss);}};document.addEventListener('pointerdown',dismiss);
 menu.onkeydown=event=>{const buttons=[...menu.querySelectorAll('button:not(:disabled)')],index=buttons.indexOf(document.activeElement);if(event.key==='Escape'){menu.remove();return;}if(event.key==='ArrowDown'||event.key==='ArrowUp'){event.preventDefault();buttons[(index+(event.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}};
}

async function showHex(initialAddress){
 const address=el('input'),go=el('button','Go to address'),view=el('pre');address.value='0x'+initialAddress.toString(16);address.setAttribute('aria-label','Hex viewer file address');
 const update=async()=>{const data=await api('hex',{address:address.value,count:256});view.textContent=Array.from({length:Math.ceil(data.working.length/16)},(_,r)=>{const start=r*16;return (data.address+start).toString(16).padStart(6,'0')+'  '+data.working.slice(start,start+16).map(v=>v.toString(16).padStart(2,'0')).join(' ');}).join('\n');};
 go.onclick=()=>safeRun(update);await update();showTool('Read-only BIN hex viewer',[el('p','Working BIN bytes at file offsets. Changes must be made through supported parameter storage. Reopen Compare → Difference list to return to differences.'),address,go,view]);
}

async function openHexWindow(item=null,address=null,key=null,index=null){
 if(!definition)throw Error('Open XDF and BIN first');
 let p=panels.get('__hex');if(!p){p={utility:true,item:{id:'__hex',title:'Hexdump (read-only)',fields:[]},node:el('section',undefined,'panel hex-window'),selected:new Map(),graphs:new Map(),fields:new Map(),offset:0};panels.set('__hex',p);$('panels').append(p.node);windows.register(p);windows.setRect(p,{x:180,y:110,width:760,height:440});}
 const owner=item&&panels.get(item.id);
 if(item){
  p.mapItem=item;
  if(address===null){
   if(owner?.cursor)followSelection(p,owner);
   else address=StorageViews.payload(item)?.address??0;
  }
 }
 if(address!==null){p.offset=Math.max(0,Math.min(original.length-1,address));p.cursor=p.offset;p.byteSelection=null;p.byteAnchor=p.offset;p.width=item?StorageViews.payload(item)?.bits/8||1:1;}if(key){p.cellKey=key;p.cellIndex=index;}
 if(p.mode==='minimized')windows.setMode(p,'normal');await renderHexWindow(p);windows.activate(p);
}
async function renderHexWindow(p){
 const head=el('h2','Hexdump · 16 bytes · read-only'),controls=el('span',undefined,'window-controls');
 for(const [action,label,symbol]of [['minimize','Minimize','_'],['maximize','Maximize / restore','□'],['close','Close','×']]){const b=el('button',symbol);b.setAttribute('aria-label',label+' hex dump');b.dataset.windowAction=action;b.onclick=()=>action==='close'?windows.close(p):windows.setMode(p,action==='minimize'?'minimized':p.mode==='maximized'?'normal':'maximized');controls.append(b);}head.append(controls);
 const content=el('div',undefined,'editor-content'),tools=el('div',undefined,'hex-controls'),input=el('input'),go=el('button','Go'),prev=el('button','◀ 256'),next=el('button','256 ▶');input.value='0x'+p.offset.toString(16);input.setAttribute('aria-label','Hex dump file address');
 go.onclick=()=>safeRun(async()=>{const a=Number(input.value);if(!Number.isInteger(a)||a<0||a>=original.length)throw Error('Address outside BIN');p.offset=a;p.cursor=a;p.width=1;p.byteSelection=null;p.byteAnchor=a;await renderHexWindow(p);});prev.disabled=p.offset===0;next.disabled=p.offset+256>=original.length;prev.onclick=()=>safeRun(async()=>{p.offset=Math.max(0,p.offset-256);await renderHexWindow(p);});next.onclick=()=>safeRun(async()=>{p.offset=Math.min(original.length-1,p.offset+256);await renderHexWindow(p);});tools.append(input,go,prev,next);
 const data=await api('hex',{address:String(p.offset),count:256});
 const owned=p.mapItem?StorageViews.bytes(p.mapItem):new Set();
 const matches=el('div',p.mapItem?'Highlighted map/axes: '+p.mapItem.title:'Click a byte to find defined storage covering it.','hex-match');
 const grid=byteGrid(data,owned,(a,event,start)=>{
  const owner=p.mapItem&&panels.get(p.mapItem.id);
  if(start===undefined&&event.shiftKey)start=p.byteAnchor;
  if(start!==undefined||event.ctrlKey||event.metaKey){
   const first=start??a;
   if(owner&&owned.has(first)&&owned.has(a)){
    selectByteRange(owner,first,a,event,false);
    p.byteSelection=StorageViews.selectionBytes(owner.fields,owner.selected.values());
    p.cursor=owner.cursor.address;p.width=owner.cursor.width;
   }else{
    const add=event.ctrlKey||event.metaKey;
    const bytes=add?new Set(p.byteSelection||[]):new Set();
    for(let i=Math.min(first,a);i<=Math.max(first,a);i++){
     if(add&&first===a&&bytes.has(i))bytes.delete(i);else bytes.add(i);
    }
    p.byteSelection=bytes;p.cursor=a;p.width=1;
   }
   p.byteAnchor=first;
   highlightBytes(grid,{address:p.cursor,width:p.width},false,p.byteSelection);
   matches.textContent=p.byteSelection.size+' bytes selected · read-only';
   return;
  }
  p.byteAnchor=a;
  p.cursor=a;p.width=1;
  const found=StorageViews.matches(definition.items,a,true);
  const local=found.filter(m=>m.item===p.mapItem);
  const hit=local.length===1?local[0]:found.length===1?found[0]:null;
  const editor=hit&&panels.get(hit.item.id);
  if(editor?.fields.has(hit.key)){
   pickCell(editor,editor.fields.get(hit.key),hit.index,false);
   p.cursor=editor.cursor.address;p.width=editor.cursor.width;
  }
  p.byteSelection=new Set(Array.from({length:p.width},(_,i)=>p.cursor+i));
  highlightBytes(grid,{address:p.cursor,width:p.width},false,p.byteSelection);
  matches.replaceChildren(el('p','File 0x'+a.toString(16)+' · '+found.length+' overlapping field(s)'));
  for(const m of found.slice(0,50)){
   const open=el('button',m.item.title+' · '+m.key+' cell '+m.index);
   open.onclick=()=>safeRun(async()=>{
    await openPanel(m.item);
    const target=panels.get(m.item.id),field=target.fields.get(m.key);
    if(!field)return;
    target.showGraph=false;
    pickCell(target,field,m.index);
    target.pendingFocus={key:m.key,index:m.index};
    await renderPanel(target);
    windows.activate(target);
   });
   matches.append(open);
  }
 });
 if(p.byteSelection)matches.textContent+=' · '+p.byteSelection.size+' bytes selected';
 if(!p.byteSelection)p.byteSelection=new Set(Array.from({length:p.width||1},(_,i)=>(p.cursor??p.offset)+i));
 highlightBytes(grid,{address:p.cursor??p.offset,width:p.width||1},false,p.byteSelection);
 content.append(tools,matches,grid);p.node.replaceChildren(head,content);windows.bind(p,head);updateCommandStates();
}

// A cursor identifies one stored value. It is distinct from the bulk selection.
function setCursor(p,f,index,reveal=false,follow=true){
 const address=StorageViews.address(f,index);
 p.cursor={key:f.key,index,address,width:f.bits/8};
 if(ClassicDesk.enabled()&&p.slice&&!p.linked&&p.showGraph&&f.role==='z'&&p.row!==Math.floor(index/f.cols)){
  p.row=Math.floor(index/f.cols);
  safeRun(()=>panels.get(p.item.id)===p&&renderPanel(p));
 }
 paintCursor(p,reveal);
 const h=panels.get('__hex');
 if(p.linked&&p.hexBox&&p.node.contains(p.hexBox))safeRun(()=>panels.get(p.item.id)===p&&syncLinkedHex(p));
 if(h&&follow){
  followSelection(h,p);
  safeRun(()=>panels.get('__hex')===h&&renderHexWindow(h));
 }
 updateCommandStates();
}
function followSelection(h,p){
 h.mapItem=p.item;
 h.cursor=p.cursor.address;
 h.width=p.cursor.width;
 h.byteSelection=StorageViews.selectionBytes(p.fields,p.selected.values());
 h.offset=StorageViews.page(p.cursor,h.offset,h.byteSelection);
 const field=p.anchor&&p.fields.get(p.anchor.key);
 h.byteAnchor=field?StorageViews.address(field,p.anchor.index):h.cursor;
}
function selectGroup(p,f,indices,anchor,index,event,reveal,follow=true){
 const additive=event.ctrlKey||event.metaKey;
 const values=TableToolbox.values(f);
 if(!additive||p.anchor?.key!==f.key)p.selected.clear();
 for(const i of indices){
  const key=f.key+':'+i;
  if(additive&&indices.length===1&&p.selected.has(key))p.selected.delete(key);
  else p.selected.set(key,{key:f.key,index:i,current:values[i],mode:f.mode});
 }
 p.anchor={key:f.key,index:anchor};
 setCursor(p,f,index,reveal,follow);
 status(p.item.title+' · '+p.selected.size+' selected · file 0x'+p.cursor.address.toString(16));
}

function selectByteRange(p,start,end,event,follow=true){
 const hits=StorageViews.span(p.fields.values(),start,end);
 const field=p.fields.get(hits[0].key);
 selectGroup(p,field,hits.map(m=>m.index),hits[0].index,hits.at(-1).index,event,true,follow);
}
function pickCell(p,f,index,follow=true){
 const field=p.fields.get(f.key);
 if(!field)return;
 p.selected.clear();
 p.selected.set(f.key+':'+index,{key:f.key,index,current:TableToolbox.values(field)[index],mode:field.mode});
 p.anchor={key:f.key,index};
 setCursor(p,field,index,true,follow);
 if(ClassicDesk.enabled())status(p.item.title+' · 1 selected · file 0x'+p.cursor.address.toString(16));
}
function paintCursor(p,reveal){
 const c=p.cursor;
 for(const cell of p.node.querySelectorAll('[data-cell]')){
  cell.classList.toggle('selected',p.selected.has(cell.dataset.cell));
  const current=!!c&&cell.dataset.cell===c.key+':'+c.index;
  cell.classList.toggle('linked-cell',current&&!!p.linked&&p.selected.has(cell.dataset.cell));
  if(current&&reveal&&!cell.closest('table').hidden)cell.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 p.redraw?.();
 if(!c||!p.readout)return;
 const f=p.fields.get(c.key);
 if(!f)return;
 const value=TableToolbox.values(f)[c.index];
 p.readout.textContent=p.selected.size+' selected · '+f.role.toUpperCase()+' · Row '+Math.floor(c.index/f.cols)+' · Column '+c.index%f.cols+
  ' · '+Number(value.toPrecision(9))+' '+(f.mode==='raw'?'raw':f.units||'')+' · 0x'+c.address.toString(16).toUpperCase()+' · '+f.bits+' bit';
}

function byteGrid(data,owned,choose){
 const grid=el('div',undefined,'hex-grid');
 for(let r=0;r<data.working.length;r+=16){
  const row=el('div',undefined,'hex-row'),bars=el('span',undefined,'hex-bars');
  row.append(el('span',(data.address+r).toString(16).padStart(6,'0'),'hex-address'));
  for(let j=r;j<Math.min(r+16,data.working.length);j++){
   const a=data.address+j,v=data.working[j],b=el('button',v.toString(16).padStart(2,'0'),'hex-byte');
   b.dataset.byte=String(a);
   b.setAttribute('aria-label','Hex byte 0x'+a.toString(16));
   if(owned.has(a))b.classList.add('in-map');
   if(v!==data.original[j])b.classList.add('changed');
   b.onclick=e=>safeRun(()=>choose(a,e));
   row.append(b);
   const bar=el('span');
   bar.style.height=Math.max(1,Math.round(v/255*20))+'px';
   bars.append(bar);
  }
  row.append(bars);grid.append(row);
 }
 bindRangeDrag(grid,'[data-byte]',n=>Number(n.dataset.byte),
  (a,b)=>Array.from({length:Math.abs(b-a)+1},(_,i)=>Math.min(a,b)+i),
  (a,b,e)=>safeRun(()=>choose(b,e,a)));
 return grid;
}

function highlightBytes(grid,c,reveal,selection=new Set()){
 let first,last;
 for(const b of grid.querySelectorAll('[data-byte]')){
  const a=Number(b.dataset.byte),selected=a>=c.address&&a<c.address+c.width;
  b.classList.toggle('cursor',selected&&selection.has(a));
  b.classList.toggle('byte-selected',selection.has(a));
  b.setAttribute('aria-pressed',String(selection.has(a)));
  if(selected){first??=b;last=b;}
 }
 if(reveal&&first){
  first.scrollIntoView({block:'nearest',inline:'nearest'});
  if(last!==first)last.scrollIntoView({block:'nearest',inline:'nearest'});
 }
}

async function syncLinkedHex(p){
 const c=p.cursor,box=p.hexBox;
 if(!c||!box||!p.linked)return;
 // Keep the grid steady within a page, even for a click on the high byte.
 const bytes=StorageViews.selectionBytes(p.fields,p.selected.values());
 const offset=StorageViews.page(c,p.hexOffset,bytes);
 if(!p.hexGrid||offset!==p.hexOffset){
  box.replaceChildren(el('div','Reading bytes…','linked-note'));
  p.hexGrid=null;
  let data;
  try{data=await api('hex',{address:String(offset),count:256});}
  catch(error){box.replaceChildren(el('div',error.message,'error'));throw error;}
  if(p.cursor!==c||box!==p.hexBox||!p.linked)return;
  p.hexOffset=offset;
  p.hexGrid=byteGrid(data,p.owned,(a,event,start)=>{
   if(box!==p.hexBox)return;
   if(start===undefined&&event.shiftKey&&p.anchor){
    const f=p.fields.get(p.anchor.key);
    if(f)start=StorageViews.address(f,p.anchor.index);
   }
   if(start!==undefined||event.metaKey||event.ctrlKey){
    selectByteRange(p,start??a,a,event);
    return;
   }
   const hits=StorageViews.matches([p.item],a,true).filter(m=>p.fields.has(m.key));
   if(hits.length===1){
    const m=hits[0];pickCell(p,p.fields.get(m.key),m.index);
    return;
   }
   p.hexNote.replaceChildren(document.createTextNode(hits.length?'Choose a field · ':'Outside this map · 0x'+a.toString(16)));
   for(const m of hits){
    const b=el('button',m.key+' cell '+m.index);
    b.onclick=()=>pickCell(p,p.fields.get(m.key),m.index);
    p.hexNote.append(b);
   }
  });
  box.replaceChildren(p.hexNote,p.hexGrid);
 }
 p.hexNote.textContent='Hex · '+bytes.size+' B selected · Drag / Shift-click · Ctrl or ⌘ toggles';
 highlightBytes(p.hexGrid,c,true,bytes);
}

function toggleLinked(p){
 if(!p.linked){
  const f=p.fields.get(StorageViews.payload(p.item)?.key);
  if(!f||f.role!=='z'||f.rows*f.cols<2)throw Error('Choose a readable map or curve');
  p.previousMode=p.mode;
  p.linked=true;
  windows.setMode(p,'maximized');
  if(!p.cursor)pickCell(p,f,0);
 }else{
  p.linked=false;
  windows.setMode(p,p.previousMode||'normal');
 }
 return renderPanel(p);
}
