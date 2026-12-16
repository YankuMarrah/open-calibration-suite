'use strict';

// Only calibration controls opt out of the browser's text editing commands.
// A single popup owns focus. Reopening or dismissing it never edits a value.
const WorkspaceMenu=(()=>{
 let popup=null,opener=null;
 const address=a=>'0x'+a.toString(16).toUpperCase();
 function place(x,y,w,h,width,height){
  return [Math.max(0,Math.min(x,width-w-4)),Math.max(0,Math.min(y,height-h-4))];
 }
 function native(target){
  return !target.closest('[data-cell]')&&!!target.closest('input,textarea,select,[contenteditable],dialog,a[href]');
 }
 function close(restore=false){
  if(!popup)return;
  const prior=opener;
  popup.remove();popup=null;opener=null;
  if(restore&&prior?.isConnected)prior.focus({preventScroll:true});
 }
 function keys(event){
  if(!popup)return;
  const buttons=[...popup.querySelectorAll('button:enabled')];
  const i=buttons.indexOf(document.activeElement),n=buttons.length;
  if(event.key==='Tab'){close(true);return;}
  if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);return;}
  if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key))return;
  event.preventDefault();event.stopPropagation();
  const next=event.key==='Home'?0:event.key==='End'?n-1:(i+(event.key==='ArrowUp'?-1:1)+n)%n;
  buttons[next]?.focus();
 }
 function show(target,x,y,title,entries){
  const menu=el('div',undefined,'cell-context-menu');
  menu.id='cell-context-menu';menu.setAttribute('role','menu');menu.setAttribute('aria-label',title);
  menu.append(el('div',title,'context-caption'));
  for(const entry of entries){
   if(!entry){menu.append(el('hr'));continue;}
   const [name,action,disabled,check]=entry;
   const button=el('button',name);
   button.setAttribute('aria-label',name);
   button.type='button';button.disabled=!!disabled;
   button.setAttribute('role',check===undefined?'menuitem':'menuitemcheckbox');
   if(check!==undefined)button.setAttribute('aria-checked',String(check));
   button.onclick=()=>{
    close();
    // A pending field commit may have replaced the editor while the menu was open.
    if(!target.isConnected){status('View refreshed. Open the menu again.');return;}
    action();
   };
   menu.append(button);
  }
  opener=target.closest('button,input,canvas,summary,[tabindex]')||document.activeElement;
  popup=menu;document.body.append(menu);
  const [left,top]=place(x,y,menu.offsetWidth,menu.offsetHeight,window.innerWidth,window.innerHeight);
  menu.style.left=left+'px';menu.style.top=top+'px';
  menu.querySelector('button:enabled')?.focus({preventScroll:true});
 }
 function command(label,id,disable=false){
  const b=$(id);
  return [label,()=>b.click(),disable||b.disabled];
 }
 function copy(label,text){
  return [label,async()=>{
   try{await navigator.clipboard.writeText(text);status('Copied · '+text);}
   catch(_){
    const box=el('textarea');box.value=text;box.readOnly=true;
    showTool(label,[el('p','Use Ctrl+C or Command+C to copy.'),box]);box.focus();box.select();
   }
  }];
 }
 function views(item){
  const f=StorageViews.payload(item);
  const options=[['Text','text']];
  if(f?.role==='z'&&f.rows*f.cols>1){
   if(ClassicDesk.enabled()||!ClassicDesk.surface(f))options.push(['2D curve','curve']);
   if(ClassicDesk.surface(f))options.push(['3D surface','surface']);
   options.push(['Linked views','linked']);
  }
  return options.map(([label,mode])=>[label,()=>safeRun(async()=>{
   await openPanel(item);
   await ClassicDesk.view(panels.get(item.id),mode);
  })]);
 }
 function hex(item){
  return ['Open hexdump',()=>safeRun(()=>openHexWindow(item))];
 }
 function mapMenu(item){
  const f=StorageViews.payload(item);
  return [item.title,[
   ['Open map',()=>safeRun(()=>openPanel(item))],...views(item),hex(item),null,
   copy('Copy map name',item.title),...(f?[copy('Copy file address',address(f.address))]:[]),
   ['Map properties…',()=>showTool(item.title,[el('p',item.categories.join(' / ')),el('p',item.description),...item.warnings.map(w=>el('p',w))])]
  ]];
 }
 function byteMenu(p,byte){
  const a=Number(byte.dataset.byte),value=byte.textContent.toUpperCase();
  const matches=StorageViews.matches(p.utility?definition.items:[p.item],a,true);
  const commands=[copy('Copy file address',address(a)),copy('Copy hex byte',value)];
  if(!p.utility)commands.push(['Inspect in hexdump',()=>safeRun(()=>openHexWindow(p.item,a))]);
  if(matches.length){
   commands.push(null);
   for(const hit of matches.slice(0,40)){
    const f=hit.item.fields.find(field=>field.key===hit.key);
    commands.push(['Show '+hit.item.title+' · '+f.role.toUpperCase()+' ['+Math.floor(hit.index/f.cols)+', '+hit.index%f.cols+']',()=>safeRun(()=>openStoredCell(hit))]);
   }
   if(matches.length>40)commands.push(['First 40 of '+matches.length+' matches',null,true]);
  }
  commands.push(null,command('Differences…','difference-list'));
  return ['Hex · '+address(a)+' · '+value+' · read-only',commands];
 }
 function shape(selection,f){
  let top=f.rows,left=f.cols,bottom=-1,right=-1,count=0,changed=false;
  for(const {key,index} of selection){
   if(key!==f.key)return {rectangle:false,changed:false};
   const r=Math.floor(index/f.cols),c=index%f.cols;
   top=Math.min(top,r);bottom=Math.max(bottom,r);
   left=Math.min(left,c);right=Math.max(right,c);
   changed=changed||f.values[index]!==f.originals[index];count++;
  }
  const rows=bottom-top+1,cols=right-left+1;
  return {rows,cols,rectangle:count>0&&count===rows*cols,changed};
 }
 function edits(p,f,index){
  const {rows,cols,rectangle,changed}=shape(p.selected.values(),f);
  // Row/column commands refer to the clicked cell even inside a prior range.
  const select=axis=>()=>safeRun(()=>{
   const row=Math.floor(index/f.cols),column=index%f.cols;
   const indices=Array.from({length:axis==='row'?f.cols:axis==='column'?f.rows:f.rows*f.cols},
    (_,i)=>axis==='row'?row*f.cols+i:axis==='column'?i*f.cols+column:i);
   selectGroup(p,f,indices,indices[0],index,{},true);
  });
  return [command('Table toolbox…','table-toolbox',f.disabled),command('Copy selected cells…','copy-cells',!rectangle),
   command('Paste grid…','paste-cells',f.disabled),copy('Copy file address',address(StorageViews.address(f,index))),null,
   ['Select row',select('row')],['Select column',select('column')],['Select entire field',select('all')],null,
   command('Interpolate X…','interpolate-x',f.disabled||!rectangle||cols<2),
   command('Interpolate Y…','interpolate-y',f.disabled||!rectangle||rows<2),
   command('Smooth selection…','smooth-cells',f.disabled||!rectangle||rows<3||cols<3),
   command('Revert to original','revert-cells',f.disabled||f.rawOnly||!changed)];
 }
 function editorMenu(p,target,event){
  const byte=target.closest('[data-byte]');
  if(byte)return byteMenu(p,byte);
  const cell=target.closest('td')?.querySelector('[data-cell]');
  const graph=target.closest('canvas')?.contextAt?.(event);
  let point=graph?.point;
  if(cell){
   const id=cell.dataset.cell,split=id.lastIndexOf(':');
   point={key:id.slice(0,split),index:Number(id.slice(split+1))};
  }
  const choices=[];
  if(graph){
   for(const button of graph.controls){
    const pressed=button.getAttribute('aria-pressed');
    choices.push([button.textContent,()=>button.click(),button.disabled,pressed===null?undefined:pressed==='true']);
   }
   choices.push(null);
   if(!point&&p.cursor?.key===graph.key&&p.selected.has(graph.key+':'+p.cursor.index))point=p.cursor;
  }
  if(point&&p.fields.has(point.key)){
   const f=p.fields.get(point.key),index=point.index;
   if(!p.selected.has(f.key+':'+index))pickCell(p,f,index);
   choices.push(...edits(p,f,index),null);
  }
  if(!p.utility){
   choices.push(...views(p.item),hex(p.item));
   if(!graph&&!point)choices.push(null);
  }else choices.push(command('Differences…','difference-list'),null);
  if(!graph&&!point){
   choices.push([p.mode==='normal'?'Maximize':'Restore',()=>windows.setMode(p,p.mode==='normal'?'maximized':'normal')],
    ['Minimize',()=>windows.setMode(p,'minimized')],['Close window',()=>windows.close(p)]);
  }
  const label=point?p.selected.size+' selected':graph?graph.surface?'3D':'2D':'Window';
  return [p.item.title+' · '+label,choices];
 }
 function workspace(){
  return ['Workspace',[
   command('Open latest project','open-latest'),command('Open XDF…','xdf'),command('Open BIN…','bin'),null,
   command('Find map…','find-parameter'),command('Hexdump…','hex-viewer'),command('Differences…','difference-list'),null,
   ['Tile windows',()=>windows.arrange('tile'),!panels.size],
   ['Cascade windows',()=>windows.arrange('cascade'),!panels.size],command('Restore windows','restore-windows',!panels.size)
  ]];
 }
 function open(event,keyboard=false){
  const target=event.target;
  if(native(target)){close();return;}
  event.preventDefault();
  if(popup?.contains(target))return;
  close();
  for(const menu of document.querySelectorAll('.menubar>details[open]'))menu.open=false;
  const panel=target.closest('.panel');
  const p=panel&&[...panels.values()].find(candidate=>candidate.node===panel);
  const row=target.closest('[data-map]');
  const item=row&&definition?.items.find(i=>String(i.id)===row.dataset.map);
  if(p)windows.activate(p);
  const rect=target.getBoundingClientRect();
  const [title,items]=p?editorMenu(p,target,keyboard?null:event):item?mapMenu(item):workspace();
  show(target,keyboard?rect.left+6:event.clientX,keyboard?rect.top+Math.min(24,rect.height):event.clientY,title,items);
 }
 function init(){
  document.addEventListener('contextmenu',event=>open(event),true);
  document.addEventListener('keydown',event=>{
   if(popup){keys(event);return;}
   if(event.key==='ContextMenu'||event.key==='F10'&&event.shiftKey)open(event,true);
  },true);
  const outside=event=>{if(popup&&!popup.contains(event.target))close();};
  for(const name of ['pointerdown','focusin'])document.addEventListener(name,outside,true);
  window.addEventListener('scroll',outside);
  window.addEventListener('blur',()=>close());
  window.addEventListener('resize',()=>close());
 }
 return {init,place,native,shape};
})();
if(typeof module!=='undefined')module.exports=WorkspaceMenu;
