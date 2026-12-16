'use strict';
const GraphView={
 datasets(f,values,rawMode,state){
  const original=rawMode&&!f.mask&&!f.rawOnly?f.originals.map(v=>(v-f.bias)/f.scale):f.originals;
  const series=[{name:'Working',values,color:'#004acb',dash:[]}];
  if(state.original!==false)series.push({name:'Opened original',values:original,color:'#777777',dash:[4,4]});
  const colors=['#c06000','#9636c7','#14803c','#c12e72'],hidden=state.hiddenSlots||[];
  const comparisons=state.allComparisons?(f.comparisons||[]):(f.comparison?[f.comparison]:[]);
  if(state.comparison!==false)for(const c of comparisons){if(state.allComparisons&&hidden.includes(c.slot))continue;series.push({name:c.slot?'Slot '+c.slot+' · '+c.name:'Comparison',values:rawMode&&!f.mask?c.raw:c.values,color:colors[(c.slot||1)-1],dash:[8,3],slot:c.slot});}

  return series;
 },
 range(series){let lo=Infinity,hi=-Infinity;for(const s of series)for(const v of s.values){if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v);}}return {lo:lo===Infinity?0:lo,range:hi-lo||1};},
 project(index,v,rows,cols,state,lo,range){
  if(rows<=1||cols<=1)return{x:30+index/Math.max(1,rows*cols-1)*540,y:215-(v-lo)/range*175};
  const r=Math.floor(index/cols),c=index%cols,z=(v-lo)/range*115,zoom=state.zoom||1,x=(c/(cols-1)-.5)*220,y=(r/(rows-1)-.5)*190;
  return{x:300+(x*Math.cos(state.angle)-y*Math.sin(state.angle))*zoom,y:140+((x*Math.sin(state.angle)+y*Math.cos(state.angle))*state.tilt-z)*zoom};
 },
 // Right clicks use screen pixels, independent of the backing bitmap size.
 hitTest(points,rect,x,y){
  let distance=10,nearest=null;
  points.forEach((point,i)=>{
   if(point.x<0||point.y<0||point.x>600||point.y>250)return;
   const d=Math.hypot(rect.left+point.x*rect.width/600-x,rect.top+point.y*rect.height/250-y);
   if(d<=distance){distance=d;nearest=i;}
  });
  return nearest;
 },
 // Only working-point centres on the visible canvas participate, even when
 // several grid positions project onto the same pixel.
 boxIndices(points,x0,y0,x1,y1){
  const left=Math.max(0,Math.min(x0,x1)),right=Math.min(600,Math.max(x0,x1));
  const top=Math.max(0,Math.min(y0,y1)),bottom=Math.min(250,Math.max(y0,y1));
  const indices=[];
  points.forEach(({x,y},index)=>{
   if(x>=left&&x<=right&&y>=top&&y<=bottom)indices.push(index);
  });
  return indices;
 },
 // Snap one shared displacement, so individual cells cannot round in opposite directions.
 snapDelta(delta,f,rawMode){
  if(f.flags&0x10000)return delta;
  const step=rawMode?1:Math.abs(f.scale);
  return Math.sign(delta)*Math.round(Math.abs(delta)/step)*step;
 },
 delta(dy,range,surface,state){return dy*range/(surface?115*(state.zoom||1):175);}
};
if(typeof module!=='undefined')module.exports=GraphView;
function graph(canvas,f,source,p,rawMode,{safeRun,commit,refresh,onSelect,onBoxSelect}){
 const blue=document.body.dataset.theme==='winols-classic',angle=blue ? .36 : -.65;
 const slice=blue&&!p.linked&&p.slice&&f.rows>1&&f.cols>1;
 const base=slice?p.row*f.cols:0;
 if(slice){
  const cut=a=>a?.slice(base,base+f.cols);
  const cmp=c=>c&&({...c,raw:cut(c.raw),values:cut(c.values)});
  source=cut(source);
  f={...f,rows:1,originals:cut(f.originals),comparison:cmp(f.comparison),comparisons:f.comparisons?.map(cmp)};
 }
 const ctx=canvas.getContext('2d'),surface=f.rows>1&&f.cols>1,state=p.graphs.get(f.key)||{angle,tilt:.55,zoom:1,original:true,comparison:true};p.graphs.set(f.key,state);
 const values=[...source];let points=[],drag=null,range=1,lo=0;
 const controls=[];
 const bar=document.createElement('div');bar.className='graph-controls';
 function button(label,fn){const b=document.createElement('button');b.textContent=label;b.type='button';b.onclick=fn;bar.append(b);controls.push(b);return b;}
 const originalButton=button('Original overlay',()=>{state.original=state.original===false;draw();});
 const compareButton=button('Comparison overlay',()=>{state.comparison=state.comparison===false;draw();});compareButton.disabled=!f.comparison;
 const loaded=f.comparisons||[],slotButtons=[];
 const allButton=button('All loaded comparisons',()=>{state.allComparisons=!state.allComparisons;draw();});allButton.disabled=!loaded.length;
 for(const c of loaded){const b=button('Overlay slot '+c.slot,()=>{const hidden=new Set(state.hiddenSlots||[]);if(hidden.has(c.slot))hidden.delete(c.slot);else hidden.add(c.slot);state.hiddenSlots=[...hidden];draw();});b.title=c.name;slotButtons.push({button:b,slot:c.slot});}

 if(surface){button('Zoom in',()=>{state.zoom=Math.min(1.6,(state.zoom||1)+.2);draw();});button('Zoom out',()=>{state.zoom=Math.max(.4,(state.zoom||1)-.2);draw();});button('Reset 3D view',()=>{Object.assign(state,{angle,tilt:.55,zoom:1});draw();});}
 let heat,mesh;
 if(blue&&surface){
  heat=button('Heat map',()=>{state.fill=state.fill===false;draw();});
  mesh=button('Mesh',()=>{state.mesh=state.mesh===false;draw();});
 }
 let boxArmed=false;
 const boxButton=surface?button('Box select',()=>{
  if(drag)return;
  boxArmed=!boxArmed;
  if(boxArmed)canvas.focus?.({preventScroll:true});
  draw();
 }):null;
 if(boxButton){
  boxButton.className='box-select';
  boxButton.title='Drag a rectangle around working points. Shortcut: Alt/Option-drag. Ctrl or Command adds to the selection.';
  canvas.tabIndex=0;
  canvas.onkeydown=e=>{
   if(e.key==='Escape'&&boxArmed&&!drag){boxArmed=false;draw();}
  };
 }
 const handle=surface?button('↕ Drag selection',null):null;
 if(handle){
  handle.className='surface-grip';
  handle.title='Drag up or down to move selected cells together. Escape cancels.';
 }
 const group=()=>surface&&p.selected?[...p.selected.values()].filter(cell=>cell.key===f.key).map(cell=>cell.index):[];
 const legend=document.createElement('span');legend.setAttribute('aria-live','polite');bar.append(legend);canvas.before(bar);
 const project=(index,v)=>{
  if(blue&&surface)return BlueSurface.point(index,v,f,state,lo,range);
  const q=GraphView.project(index,v,f.rows,f.cols,state,lo,range);
  // Center the surface vertically, including the height of the Z range.
  if(surface)q.y+=125-140+57.5*state.zoom;
  return q;
 };
 function draw(){
  const series=GraphView.datasets(f,values,rawMode,state);
  if(blue&&surface&&state.original!==false&&series[1].values.every((v,i)=>v===values[i]))series.splice(1,1);
  // Hold the projection steady until release, including when the whole map moves.
  if(!drag||drag.rotate)({lo,range}=GraphView.range(series));
  if(boxButton){
   const selecting=boxArmed||!!drag?.box;
   boxButton.setAttribute('aria-pressed',String(selecting));
   if(canvas.style)canvas.style.cursor=selecting?'crosshair':'';
  }
  if(handle){
   const count=group().length;
   handle.disabled=f.disabled||count<2;
   handle.textContent=count<2?'↕ Drag selection':'↕ Drag '+count+' cells';
  }
  originalButton.setAttribute('aria-pressed',String(state.original!==false));compareButton.setAttribute('aria-pressed',String(state.comparison!==false&&!!f.comparison));
  allButton.setAttribute('aria-pressed',String(!!state.allComparisons));
  for(const entry of slotButtons){entry.button.disabled=!state.allComparisons||state.comparison===false;entry.button.setAttribute('aria-pressed',String(state.allComparisons&&state.comparison!==false&&!(state.hiddenSlots||[]).includes(entry.slot)));}
  legend.textContent=series.map(s=>s.name+(s.slot?' ('+['orange','purple','green','pink'][s.slot-1]+' dashed)':'')).join(' · ')+(surface&&!blue?' · Zoom '+Math.round((state.zoom||1)*100)+'%':'');

  const width=canvas.clientWidth||600,height=canvas.clientHeight||250;
  if(blue){
   const ratio=Math.min(2,window.devicePixelRatio||1);
   const w=Math.round(width*ratio),h=Math.round(height*ratio);
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   ctx.setTransform(w/600,0,0,h/250,0,0);
   if(heat){
    heat.setAttribute('aria-pressed',String(state.fill!==false));
    mesh.disabled=state.fill===false;
    mesh.setAttribute('aria-pressed',String(mesh.disabled||state.mesh!==false));
   }
   const colors=['#90edff','#fff3a0','#ffab5c','#e6a7ff','#71ffbc','#ff9fd2'];
   series.forEach((s,i)=>s.color=colors[s.slot?s.slot+1:Math.min(i,1)]);
  }
  ctx.clearRect(0,0,600,250);ctx.fillStyle=document.body.dataset.theme!=='dark'?'#202020':'#cedbec';ctx.font='11px system-ui';
  let hint=surface?'Drag to rotate · Shift-drag a point to edit':'Click to select · Drag a point to edit';
  if(handle&&!handle.disabled)hint='Drag to rotate · Shift-drag a selected point to move the group';
  if(boxArmed)hint='Drag around points · Ctrl/⌘ adds · Esc cancels';
  if(drag?.box){
   const n=drag.box.indices.length;
   hint=(drag.box.add?'Add box · ':'Box · ')+n+(n===1?' point':' points')+' · Esc cancels';
  }
  if(drag?.cells?.length>1){
   const amount=Number(drag.delta.toPrecision(6));
   hint=drag.cells.length+' cells · Δ '+(amount>0?'+':'')+amount+' '+(rawMode?'raw':f.units||'')+' · Esc cancels';
  }
  points=values.map((v,i)=>project(i,v));
  if(blue){
   if(surface)BlueSurface.draw(ctx,points,f,p.fields,state,lo,range,width,height);
   else{
    ctx.save();ctx.strokeStyle='#5666cb';ctx.lineWidth=.6;ctx.setLineDash([1,3]);
    for(let y=40;y<=215;y+=35){ctx.beginPath();ctx.moveTo(30,y);ctx.lineTo(570,y);ctx.stroke();}
    ctx.restore();
   }
   ctx.save();ctx.scale(600/width,250/height);ctx.fillStyle='#dfeaff';ctx.font='11px Tahoma, sans-serif';
   ctx.fillText(hint,8,15,width-16);
   if(!surface){
    ctx.font='11px monospace';
    for(let i=0;i<=5;i++)ctx.fillText(Number((lo+i*range/5).toPrecision(4)),3,(215-35*i)*height/250+4,width*.046);
    const steps=Math.min(f.rows*f.cols-1,Math.max(1,Math.floor(width/55)));
    for(let t=0;t<=steps;t++){
     const i=Math.round((values.length-1)*t/steps);
     ctx.fillText(i,(30+540*i/(values.length-1))*width/600-3,height-8);
    }
   }
   if(surface){
    const min=Number(lo.toPrecision(6)),max=Number((lo+range).toPrecision(6));
    legend.textContent='Rot '+((Math.round(state.angle*180/Math.PI)%360+360)%360)+'° · '+Math.round(state.zoom*100)+'% · '+legend.textContent;
    if(height<260||width<570){
     legend.textContent+=' · '+min+' … '+max+' '+(rawMode?'raw':f.units||'');
    }else{
     const ramp=ctx.createLinearGradient(0,0,106,0);
     BlueSurface.palette.forEach((c,i)=>ramp.addColorStop(i/(BlueSurface.palette.length-1),c));
     ctx.translate(10,height-16);ctx.fillStyle=ramp;ctx.fillRect(0,0,106,7);
     ctx.fillStyle='#fff';ctx.font='11px monospace';ctx.fillText(min+' … '+max+' '+(rawMode?'raw':f.units||''),0,-5);
    }
   }
   ctx.restore();
   ctx.lineWidth=600/width;
  }else ctx.fillText(hint,14,18);
  for(const s of [...series].reverse()){
   if(blue&&surface&&s===series[0])continue;
   ctx.strokeStyle=s.color;ctx.setLineDash(s.dash);
   // One-dimensional fields can be stored as either a single row or column.
   const paths=surface?Array.from({length:f.rows},(_,r)=>Array.from({length:f.cols},(_,c)=>r*f.cols+c)):[Array.from({length:values.length},(_,i)=>i)];
   if(surface)for(let c=0;c<f.cols;c++)paths.push(Array.from({length:f.rows},(_,r)=>r*f.cols+c));
   for(const path of paths){ctx.beginPath();path.forEach((i,j)=>{const q=project(i,s.values[i]);if(j)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);});ctx.stroke();}
  }
  ctx.setLineDash([]);ctx.fillStyle=blue?'#efffff':'#c50000';for(const q of points){ctx.beginPath();ctx.arc(q.x,q.y,blue&&surface?Math.min(1.6,800/width):3,0,Math.PI*2);ctx.fill();}
  // A selected axis value marks the full matching row or column.
  const selected=p.selected?p.selected.values():(p.cursor?[p.cursor]:[]);
  for(const {key,index} of selected){
   const active=p.cursor?.key===key&&p.cursor.index===index;
   if(key===f.key){
    const pt=points[index-base];
    if(!active&&pt){
     ctx.beginPath();ctx.arc(pt.x,pt.y,4,0,2*Math.PI);
     ctx.fillStyle='#50e4ff';ctx.fill();ctx.strokeStyle='#052750';ctx.stroke();
    }
    continue;
   }
   if(slice)continue;
   const axis=p.fields?.get(key),column=axis?.role==='x';
   if(!axis||!['x','y'].includes(axis.role)||axis.rows*axis.cols!==(column?f.cols:f.rows))continue;
   ctx.strokeStyle=active?'#df8c00':'#009ebd';ctx.lineWidth=3;ctx.beginPath();
   for(let i=0;i<(column?f.rows:f.cols);i++){
    const pt=points[column?i*f.cols+index:index*f.cols+i];
    if(i)ctx.lineTo(pt.x,pt.y);else ctx.moveTo(pt.x,pt.y);
   }
   ctx.stroke();ctx.lineWidth=1;
  }
  if(p.cursor?.key===f.key&&(!p.selected||p.selected.has(f.key+':'+p.cursor.index))){
   const q=points[p.cursor.index-base];
   if(q){
    ctx.beginPath();ctx.arc(q.x,q.y,6,0,2*Math.PI);
    ctx.fillStyle='#ffdf22';ctx.fill();ctx.strokeStyle='#111';ctx.stroke();
    ctx.fillStyle='#111';ctx.beginPath();ctx.arc(q.x,q.y,2,0,2*Math.PI);ctx.fill();
   }
  }
  if(drag?.box){
   const {x,y,endX,endY,indices}=drag.box;
   ctx.save();
   ctx.fillStyle='rgba(0,155,230,.14)';
   ctx.fillRect(x,y,endX-x,endY-y);
   ctx.strokeStyle=blue||document.body.dataset.theme==='dark'?'#77e9ff':'#005091';
   ctx.setLineDash([5,3]);ctx.strokeRect(x,y,endX-x,endY-y);ctx.setLineDash([]);
   ctx.fillStyle='#58f5e7';
   for(const i of indices){
    const pt=points[i];
    ctx.beginPath();ctx.arc(pt.x,pt.y,5,0,2*Math.PI);ctx.fill();ctx.stroke();
   }
   ctx.restore();
  }
 }
 function begin(e,target,indices,rotate=false,point=null,box=null){
  const rect=canvas.getBoundingClientRect();
  drag={id:e.pointerId,target,x:e.clientX,y:e.clientY,sx:600/rect.width,sy:250/rect.height,
   box,rotate,point,angle:state.angle,tilt:state.tilt,range,delta:0,
   cells:indices.map(index=>({index,old:values[index]}))};
  target.setPointerCapture(e.pointerId);
  document.addEventListener?.('keydown',escape,true);
  draw();
 }
 canvas.tabIndex=0;
 canvas.contextAt=event=>{
  const rect=canvas.getBoundingClientRect();
  const index=event&&!drag?GraphView.hitTest(points,rect,event.clientX,event.clientY):null;
  return {key:f.key,surface,point:index===null?null:{key:f.key,index:index+base},
   controls:controls.filter(b=>b!==handle&&b!==allButton&&!(b===compareButton&&b.disabled)&&!slotButtons.some(slot=>slot.button===b))};
 };
 canvas.onpointerdown=e=>{
  if(e.button!==0||drag)return;
  const rect=canvas.getBoundingClientRect();
  const x=(e.clientX-rect.left)*600/rect.width,y=(e.clientY-rect.top)*250/rect.height;
  if(surface&&(boxArmed||e.altKey)){
   boxArmed=false;
   begin(e,canvas,[],false,null,{x,y,endX:x,endY:y,indices:[],add:e.ctrlKey||e.metaKey});
   return;
  }
  let nearest=null,distance=12;
  points.forEach((pt,i)=>{
   const d=Math.hypot(pt.x-x,pt.y-y);
   if(d<=distance){distance=d;nearest=i;}
  });
  if(surface&&!e.shiftKey){begin(e,canvas,[],true,nearest);return;}
  if(nearest===null)return;
  const indices=group();
  if(indices.length>1&&indices.includes(nearest)){
   begin(e,canvas,indices);
  }else{
   onSelect?.(nearest+base);
   begin(e,canvas,[nearest]);
  }
 };
 if(handle)handle.onpointerdown=e=>{
  if(e.button!==0||drag||handle.disabled)return;
  const indices=group();
  if(indices.length>1)begin(e,handle,indices);
 };
 function move(e){
  if(!drag||e.pointerId!==undefined&&drag.id!==e.pointerId)return;
  const dx=(e.clientX-drag.x)*drag.sx,dy=(drag.y-e.clientY)*drag.sy;
  if(!drag.moved&&(drag.rotate||drag.box?Math.hypot(dx,dy):Math.abs(dy))<3)return;
  drag.moved=true;
  if(drag.box){
   const b=drag.box;
   b.endX=b.x+dx;b.endY=b.y-dy;
   b.indices=GraphView.boxIndices(points,b.x,b.y,b.endX,b.endY);
  }else if(drag.rotate){
   state.angle=drag.angle+dx/150;
   state.tilt=Math.max(.1,Math.min(1,drag.tilt-dy/200));
  }else if(!f.disabled){
   const delta=GraphView.delta(dy,drag.range,surface,state);
   drag.delta=drag.cells.length>1||rawMode?GraphView.snapDelta(delta,f,rawMode):delta;
   for(const {index,old} of drag.cells)values[index]=old+drag.delta;
  }
  draw();
 }
 function finish(e,cancel=false){
  if(!drag||e?.pointerId!==undefined&&drag.id!==e.pointerId)return;
  // Pointer capture may deliver the last corner only on release.
  if(drag.box&&!cancel&&Number.isFinite(e.clientX)&&Number.isFinite(e.clientY))move(e);
  const d=drag;drag=null;
  document.removeEventListener?.('keydown',escape,true);
  if(d.target.hasPointerCapture?.(d.id))d.target.releasePointerCapture(d.id);
  if(cancel||canvas.isConnected===false){
   for(const {index,old} of d.cells)values[index]=old;
   draw();return;
  }
  if(d.box){
   const {indices,add}=d.box;
   if(indices.length){
    const selection=add?[...new Set([...group(),...indices])]:indices;
    onBoxSelect?.(selection,indices[0],indices.at(-1));
   }
   draw();return;
  }
  if(d.rotate){if(!d.moved&&d.point!==null)onSelect?.(d.point);return;}
  if(f.disabled||!d.delta){draw();return;}
  const changes=d.cells.map(({index})=>({key:f.key,index:index+base,value:values[index],mode:rawMode?'raw':'converted'}));
  safeRun(async()=>{
   if(canvas.isConnected===false)return;
   try{
    if(changes.some(c=>!Number.isFinite(c.value)))throw Error('Non-finite graph value');
    await commit(changes);
   }catch(e){await refresh();throw e;}
  });
 }
 function escape(e){if(e.key==='Escape')finish(null,true);}
 for(const target of [canvas,handle].filter(Boolean)){
  target.onpointermove=move;
  target.onpointerup=e=>finish(e);
  target.onpointercancel=target.onlostpointercapture=e=>finish(e,true);
 }
 if(blue&&typeof ResizeObserver!=='undefined'){
  p.graphObserver=new ResizeObserver(draw);p.graphObserver.observe(canvas);
 }
 draw();
 return draw;
}
