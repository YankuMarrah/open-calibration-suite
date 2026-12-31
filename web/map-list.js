'use strict';

// Keep a reviewed list only for its original in-memory workspace.
const MapList=(()=>{
 const reviews=new WeakMap(), pageSize=40;
 function show(workspace){
  if(!workspace)throw Error('Open XDF and BIN first');
  const items=new Map(workspace.items.map(item=>[item.id,item]));
  const input=el('input'),body=el('div',undefined,'map-review');
  input.type='file';input.accept='.csv,.json';input.setAttribute('aria-label','Choose a CSV or JSON map list');
  const current=()=>workspace===definition&&body.isConnected&&$('tool-dialog').open;
  function clear(){
   reviews.delete(workspace);body.replaceChildren();input.value='';$('tool-error').hidden=true;
  }
  function draw(state){
   const {file,entries,ignored}=state;
   const count=entries.filter(row=>row.id!==undefined).length;
   const summary=el('strong',file+' · '+count+' of '+entries.length+' locations available');
   const search=el('input'),filter=el('select'),controls=el('div'),list=el('div',undefined,'map-results');
   search.type='search';search.placeholder='Name or 0x offset';search.value=state.query;
   search.setAttribute('aria-label','Find map list entry');filter.setAttribute('aria-label','Map list status');
   for(const name of ['All entries','Available','Unresolved'])filter.append(el('option',name));
   filter.selectedIndex=state.filter;
   const prev=el('button','Previous'),next=el('button','Next'),range=el('span'),discard=el('button','Clear list');
   discard.onclick=clear;range.setAttribute('aria-live','polite');
   controls.append(search,filter,prev,range,next,discard);
   body.replaceChildren(summary,controls,list);
   if(ignored.length)body.append(el('p','Ignored columns · '+ignored.join(', ')));
   function render(){
    const q=state.query.trim().toLowerCase();
    const rows=entries.filter(row=>{
     if(state.filter&&state.filter!==(row.id===undefined?2:1))return false;
     return [row.name,items.get(row.id)?.title,'0x'+row.offset.toString(16)].join(' ').toLowerCase().includes(q);
    });
    const start=state.page*pageSize;
    prev.disabled=start===0;next.disabled=start+pageSize>=rows.length;
    range.textContent=rows.length?(start+1)+'–'+Math.min(rows.length,start+pageSize)+' of '+rows.length:'No results';
    list.replaceChildren();list.scrollTop=0;
    for(const row of rows.slice(start,start+pageSize)){
     const line=el('div'),item=items.get(row.id);
     line.append(el('code','0x'+row.offset.toString(16).toUpperCase()),el('span',row.name),
      el('span',row.cols?row.cols+' × '+row.rows:'—'));
     if(item){
      const jump=el('button','Open · '+item.title);
      jump.onclick=()=>safeRun(async()=>{
       if(!current()||reviews.get(workspace)!==state)return;
       await openPanel(item);if(current())$('tool-dialog').close();
      });
      line.append(jump);
     }else line.append(el('span',row.status));
     list.append(line);
    }
   }
   search.oninput=filter.onchange=()=>{
    state.query=search.value;state.filter=filter.selectedIndex;state.page=0;render();
   };
   prev.onclick=()=>{state.page--;render();};next.onclick=()=>{state.page++;render();};
   render();
  }
  input.onchange=()=>{
   const file=input.files[0];if(!file)return;
   clear();input.disabled=true;
   safeRun(async()=>{
    try{
     if(!current())return;
     if(!file.size||file.size>2097152)throw Error('Select a nonempty map list up to 2 MiB');
     if(!/\.(csv|json)$/i.test(file.name))throw Error('Choose a CSV or JSON file');
     const format=file.name.split('.').pop().toLowerCase();
     const data=await api('map-list',{file:base64(new Uint8Array(await file.arrayBuffer())),format});
     if(!current())return;
     if(data.xdf!==workspace.sha256)throw Error('The active definition changed. Reopen the workspace.');
     const state={...data,file:file.name,page:0,query:'',filter:0};
     reviews.set(workspace,state);draw(state);
    }catch(error){if(current())throw error;}
    finally{input.disabled=false;}
   });
  };
  showTool('Review CSV / JSON map list',[
   el('p','Use UTF-8 with Name, Address (decimal file offset), Columns and Rows. JSON must be a flat array of objects.'),
   el('p','Confirm the same project origin as this BIN. Links use offset and shape only. All storage, units and editing rules come from the current XDF. No definitions or values are imported.'),
   input,body
  ]);
  if(reviews.has(workspace))draw(reviews.get(workspace));
 }
 return {show};
})();
