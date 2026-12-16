'use strict';

// The Classic workspace uses the same command targets and editor state as
// the other appearances. Build the mirrors before initializeAppearance binds.
const ClassicDesk=(()=>{
 const menus={
  Project:['open-latest|Open latest project','xdf|Open definition (XDF)…','bin|Open binary (BIN)…','open|Reload selected files','map-list|Review CSV / JSON map list…','inspect-ols|Inspect OLS file…',null,'save|Export edited BIN…|Ctrl+S','receipt|Export edit receipt…','item-summary|Export map list…',null,'comparison-slots|Versions and comparisons…','compare-file|Load comparison in slot 1…','clear-comparison|Remove active comparison',null,'definition-info|Project properties…','close-workspace|Close project'],
  Edit:['undo|Undo|Ctrl+Z','redo|Redo|Ctrl+Y',null,'copy-cells|Copy…','paste-cells|Paste…','revert-cells|Restore original values',null,'table-toolbox|Change values…','interpolate-x|Interpolate horizontally…','interpolate-y|Interpolate vertically…','interpolate-xy|Interpolate both directions…','smooth-cells|Smooth…'],
  Hardware:['!hardware|Offline mode · hardware unavailable…'],
  View:['!text|Text','!curve|2D','!surface|3D','!linked|Linked views','hex-viewer|Hexdump…','toggle-graph|Toggle table / graph|F11',null,'pref-originals|Original cell values','pref-heatmap|Table colors','pref-reverseRows|Reverse rows','pref-reverseColumns|Reverse columns',null,'@winols-classic|WinOLS Classic','@winols|WinOLS-inspired','@classic|Classic Windows','@dark|Modern Dark'],
  Selection:['!box|Box select in 3D|Alt+drag','select-row|Select row','select-column|Select column','select-all-cells|Select all',null,'!changes|Select changed cells','!invert|Invert selection','!clear|Select nothing'],
  Search:['find-parameter|Find map…|Ctrl+F','!next|Find next','!previous|Find previous',null,'difference-list|Find differences…','hex-viewer|Go to address in hexdump…'],
  Miscellaneous:['profile|Load checksum profile…','checksum|Checksum Manager…',null,'export-layout|Save workspace layout…','import-layout|Restore workspace layout…'],
  Window:['#cascade|Cascade','#tile|Tile','restore-windows|Restore all','next-window|Next window|Ctrl+F6','close-panels|Close all',null,'difference-list|Differences…','comparison-slots|Comparisons…'],
  '?':['workflow-help|Editing quick guide','feature-status|Features and limitations…']
 };
 const enabled=()=>document.body.dataset.theme==='winols-classic';
 const payload=p=>p&&!p.utility?p.fields.get(StorageViews.payload(p.item)?.key):null;
 const surface=f=>f?.rows>1&&f.cols>1;
 const views={text:'Text',curve:'2D',surface:'3D',linked:'Linked'};
 function available(mode,f){
  if(mode==='text')return true;
  if(!f||f.role!=='z'||f.rows*f.cols<2)return false;
  return mode!=='surface'||surface(f);
 }
 function current(p,f){
  return p.linked?'linked':!p.showGraph?'text':surface(f)&&!p.slice?'surface':'curve';
 }
 async function view(p,mode){
  const f=payload(p);
  if(!available(mode,f))return;
  windows.activate(p);
  if(mode==='linked'){if(!p.linked)await toggleLinked(p);return;}
  p.showGraph=mode!=='text';
  p.slice=surface(f)&&mode==='curve';
  if(p.slice)p.row=p.cursor?.key===f.key?Math.floor(p.cursor.index/f.cols):p.row||0;
  if(p.linked)return toggleLinked(p);
  await renderPanel(p);
 }
 function tabs(p,f){
  const strip=el('div',undefined,'map-tabs');
  for(const [mode,label] of Object.entries(views)){
   const b=el('button',label);
   b.disabled=!available(mode,f);b.setAttribute('aria-pressed',String(mode===current(p,f)));
   b.onclick=()=>safeRun(()=>view(p,mode));strip.append(b);
  }
  const hex=el('button','Hexdump');hex.onclick=()=>safeRun(()=>openHexWindow(p.item));strip.append(hex);
  if(current(p,f)==='curve'&&surface(f)){
   const rows=el('select');rows.setAttribute('aria-label','2D row');
   for(let i=0;i<f.rows;i++)rows.append(el('option','Row '+i));
   rows.selectedIndex=p.row;
   rows.onchange=()=>safeRun(async()=>{
    p.row=rows.selectedIndex;pickCell(p,f,p.row*f.cols);await renderPanel(p);
   });
   strip.append(rows);
  }
  if(f)strip.append(el('span',f.cols+' × '+f.rows+'   ·   '+f.bits+' bit   ·   0x'+f.address.toString(16).toUpperCase()+'   ·   '+(f.mode==='raw'?'raw':f.units||'unitless')));
  return strip;
 }
 function tree(items,query){
  const groups=new Map(),filter=$('map-filter').value;
  for(const {item,field:f} of StorageViews.list(items)){
   const kind=surface(f)?'3D':f&&f.rows*f.cols>1?'2D':'Scalar';
   if(filter&&filter!==kind)continue;
   const address=f?'0x'+f.address.toString(16):'—';
   if(![item.title,item.description,address,...item.categories].join(' ').toLowerCase().includes(query))continue;
   const category=$('by-address').checked?'File address':item.categories[0]||'Uncategorized';
   if(!groups.has(category))groups.set(category,[]);
   groups.get(category).push({item,f,address});
  }
  const fragment=document.createDocumentFragment();
  for(const [title,entries] of groups){
   const folder=el('details'),label=el('summary',title+'  ('+entries.length+')');
   folder.open=$('by-address').checked||!!query||items.length<60||entries.some(e=>panels.has(e.item.id));
   folder.append(label);
   for(const {item,f,address} of entries){
    const b=el('button',undefined,'map-row');
    b.dataset.map=item.id;b.title=item.title+' · '+address;b.setAttribute('aria-label',item.title);
    if($('by-address').checked)b.append(el('small',address));
    b.append(el('span',item.title),el('small',f?f.cols+'×'+f.rows:'—'));
    b.onclick=()=>safeRun(async()=>{await openPanel(item);if(panels.has('__hex'))await openHexWindow(item);});
    folder.append(b);
   }
   fragment.append(folder);
  }
  if(!groups.size)fragment.append(el('p','No matching maps.'));
  $('tree').replaceChildren(fragment);markActive(windows.activePanel());
 }
 function markActive(panel){
  const previous=$('tree').querySelector('[aria-current]');
  if(!previous&&!panel||previous?.dataset.map===String(panel?.item.id))return;
  previous?.removeAttribute('aria-current');
  if(panel)$('tree').querySelector('[data-map="'+CSS.escape(String(panel.item.id))+'"]')?.setAttribute('aria-current','true');
 }
 function run(key){
  const p=windows.activePanel(),f=payload(p);
  if(key in views)return view(p,key);
  if(key==='hardware')return showTool('Offline workspace',[el('p','Hardware connections, programming and flashing are unavailable. Project exports save a separate local file.')]);
  if(key==='next'||key==='previous'){
   const list=[...$('tree').querySelectorAll('[data-map]')];
   if(!list.length)return;
   const index=list.findIndex(b=>b.hasAttribute('aria-current'));
   const b=list[(index+(key==='next'?1:index<0?0:-1)+list.length)%list.length];
   b.closest('details').open=true;b.scrollIntoView({block:'nearest'});b.click();return;
  }
  if(key==='box')return p.node.querySelector('.box-select')?.click();
  const field=p.fields.get(p.anchor?.key)||f;
  if(!field)return;
  const indices=[];
  for(let i=0;i<field.values.length;i++){
   if(key==='invert'&&!p.selected.has(field.key+':'+i)||key==='changes'&&field.values[i]!==field.originals[i])indices.push(i);
  }
  if(indices.length)return selectGroup(p,field,indices,indices[0],indices.at(-1),{},true);
  p.selected.clear();p.anchor=null;
  if(p.cursor)setCursor(p,p.fields.get(p.cursor.key),p.cursor.index);
  status('0 cells selected');
 }
 function sync(panel){
  if(!enabled())return;
  const f=payload(panel);markActive(windows.activePanel());
  for(const b of document.querySelectorAll('[data-desk]')){
   const key=b.dataset.desk;
   if(key in views){
    b.disabled=!panel||!available(key,f);
    b.setAttribute('aria-pressed',String(!!panel&&current(panel,f)===key));
   }else if(key==='box')b.disabled=!panel?.node.querySelector('.box-select');
   else if(key==='next'||key==='previous')b.disabled=!definition;
   else if(key!=='hardware')b.disabled=!f;
  }
  for(const b of document.querySelectorAll('.ols-only [data-command^="pref-"]'))b.setAttribute('aria-pressed',String($(b.dataset.command).checked));
 }
 function toolbar(){
  // Original 16-unit desktop glyphs. The text remains the accessible name.
  const icons={
   'open-latest':['#ffd35c','M1 3h5l2 2h6v2H4l-3 6z M4 8h12l-3 6H1z'],
   xdf:['#6be5ff','M2 1h12v14H2z M3 4v2h10V4z M3 8v2h4V8z M9 8v2h4V8z M3 12v2h4v-2z M9 12v2h4v-2z'],
   bin:['#ffc276','M3 3h10v10H3z M5 5v6h6V5z M4 0h2v2H4z M10 0h2v2h-2z M4 14h2v2H4z M10 14h2v2h-2z M0 4h2v2H0z M0 10h2v2H0z M14 4h2v2h-2z M14 10h2v2h-2z'],
   open:['#a7ff91','M14 1v6H8l2-2a4 4 0 1 0 1.7 5h2.6A6.6 6.6 0 1 1 12 3z'],
   undo:['#a0eeff','M1 6l6-5v4c6 0 8 3 8 9-2-5-5-6-8-6v4z'],
   save:['#a0eeff','M1 1h12l2 2v12H1z M4 1v5h7V1z M4 9v5h8V9z'],
   receipt:['#fff1ad','M3 1h8l3 3v11H3z M5 5v1h6V5z M5 8v1h7V8z M5 11v1h5v-1z'],
   checksum:['#82ffb3','M1 9l2-2 4 4 7-10 2 2-9 12z']
  };
  icons.redo=icons.undo;icons.profile=icons.receipt;
  const ns='http://www.w3.org/2000/svg';
  for(const control of document.querySelectorAll('nav>button,nav>label')){
   const id=control.id||control.querySelector('input')?.id;
   if(!icons[id])continue;
   const svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
   svg.setAttribute('class','ols-only tool-icon');svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');
   path.setAttribute('fill',icons[id][0]);path.setAttribute('fill-rule','evenodd');path.setAttribute('d',icons[id][1]);
   if(id==='redo')path.setAttribute('transform','translate(16 0) scale(-1 1)');
   svg.append(path);control.prepend(svg);
  }
 }
 function init(){
  const bar=document.querySelector('.ols-only.menubar');if(!bar)return;
  for(const [name,items] of Object.entries(menus)){
   const menu=el('details'),list=el('div',undefined,'menu');
   menu.append(el('summary',name),list);bar.append(menu);
   for(const item of items){
    if(!item){list.append(el('hr'));continue;}
    const [target,label,shortcut]=item.split('|'),b=el('button',label);
    const type=({'!':'desk','@':'theme','#':'layout'})[target[0]];
    b.dataset[type||'command']=type?target.slice(1):target;
    if(shortcut)b.append(el('kbd',shortcut));list.append(b);
   }
   menu.onpointerenter=e=>{if(e.pointerType==='mouse'&&bar.querySelector('details[open]'))menu.open=true;};
   menu.ontoggle=()=>{
    if(!menu.open)return;
    if(name==='Window')list.append($('window-list'));
    sync(windows.activePanel()?.utility?null:windows.activePanel());
    list.style.left='0px';list.style.left=Math.min(0,window.innerWidth-list.getBoundingClientRect().right-4)+'px';
   };
  }
  bar.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
   const all=[...bar.children],index=all.indexOf(e.target.closest('details'));
   const next=all[(index+(e.key==='ArrowLeft'?-1:1)+all.length)%all.length];
   e.preventDefault();next.open=true;next.querySelector('summary').focus();
  };
  for(const b of document.querySelectorAll('[data-desk]'))b.onclick=()=>safeRun(()=>run(b.dataset.desk));
  $('map-filter').onchange=$('by-address').onchange=renderTree;
  toolbar();
  for(const button of bar.querySelectorAll('[data-command]')){
   if(!$(button.dataset.command))throw Error('Missing command '+button.dataset.command);
  }
 }
 function appearance(){
  const old=document.querySelector('.standard-menus');if(!old)return;
  if(!enabled())old.querySelector('[data-layout]').closest('.menu').append($('window-list'));
  document.querySelector('.aside-title').textContent=enabled()?'Projects, Versions & Maps':'PARAMETER EXPLORER';
 }
 return {init,enabled,tree,tabs,view,appearance,sync,surface};
})();
