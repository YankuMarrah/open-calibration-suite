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
 delta(dy,range,surface,state){return dy*range/(surface?115*(state.zoom||1):175);}
};
if(typeof module!=='undefined')module.exports=GraphView;
function graph(canvas,f,source,p,rawMode,{safeRun,commit,refresh}){
 const ctx=canvas.getContext('2d'),surface=f.rows>1&&f.cols>1,state=p.graphs.get(f.key)||{angle:-.65,tilt:.55,zoom:1,original:true,comparison:true};p.graphs.set(f.key,state);
 const values=[...source];let points=[],drag=null,range=1,lo=0;
 const bar=document.createElement('div');bar.className='graph-controls';
 function button(label,fn){const b=document.createElement('button');b.textContent=label;b.type='button';b.onclick=fn;bar.append(b);return b;}
 const originalButton=button('Original overlay',()=>{state.original=state.original===false;draw();});
 const compareButton=button('Comparison overlay',()=>{state.comparison=state.comparison===false;draw();});compareButton.disabled=!f.comparison;
 const loaded=f.comparisons||[],slotButtons=[];
 const allButton=button('All loaded comparisons',()=>{state.allComparisons=!state.allComparisons;draw();});allButton.disabled=!loaded.length;
 for(const c of loaded){const b=button('Overlay slot '+c.slot,()=>{const hidden=new Set(state.hiddenSlots||[]);if(hidden.has(c.slot))hidden.delete(c.slot);else hidden.add(c.slot);state.hiddenSlots=[...hidden];draw();});b.title=c.name;slotButtons.push({button:b,slot:c.slot});}

 if(surface){button('Zoom in',()=>{state.zoom=Math.min(1.6,(state.zoom||1)+.2);draw();});button('Zoom out',()=>{state.zoom=Math.max(.4,(state.zoom||1)-.2);draw();});button('Reset 3D view',()=>{Object.assign(state,{angle:-.65,tilt:.55,zoom:1});draw();});}
 const legend=document.createElement('span');legend.setAttribute('aria-live','polite');bar.append(legend);canvas.before(bar);
 const project=(index,v)=>GraphView.project(index,v,f.rows,f.cols,state,lo,range);
 function draw(){
  const series=GraphView.datasets(f,values,rawMode,state);({lo,range}=GraphView.range(series));
  originalButton.setAttribute('aria-pressed',String(state.original!==false));compareButton.setAttribute('aria-pressed',String(state.comparison!==false&&!!f.comparison));
  allButton.setAttribute('aria-pressed',String(!!state.allComparisons));
  for(const entry of slotButtons){entry.button.disabled=!state.allComparisons||state.comparison===false;entry.button.setAttribute('aria-pressed',String(state.allComparisons&&state.comparison!==false&&!(state.hiddenSlots||[]).includes(entry.slot)));}
  legend.textContent=series.map(s=>s.name+(s.slot?' ('+['orange','purple','green','pink'][s.slot-1]+' dashed)':'')).join(' · ')+(surface?' · Zoom '+Math.round((state.zoom||1)*100)+'%':'');

  ctx.clearRect(0,0,600,250);ctx.fillStyle=document.body.dataset.theme==='classic'?'#202020':'#cedbec';ctx.font='11px system-ui';ctx.fillText(surface?'Drag to rotate · Shift-drag point to edit':'Drag a point to edit',14,18);
  for(const s of [...series].reverse()){
   ctx.strokeStyle=s.color;ctx.setLineDash(s.dash);
   // One-dimensional fields can be stored as either a single row or column.
   const paths=surface?Array.from({length:f.rows},(_,r)=>Array.from({length:f.cols},(_,c)=>r*f.cols+c)):[Array.from({length:values.length},(_,i)=>i)];
   if(surface)for(let c=0;c<f.cols;c++)paths.push(Array.from({length:f.rows},(_,r)=>r*f.cols+c));
   for(const path of paths){ctx.beginPath();path.forEach((i,j)=>{const q=project(i,s.values[i]);if(j)ctx.lineTo(q.x,q.y);else ctx.moveTo(q.x,q.y);});ctx.stroke();}
  }
  ctx.setLineDash([]);points=values.map((v,i)=>project(i,v));ctx.fillStyle='#c50000';for(const q of points){ctx.beginPath();ctx.arc(q.x,q.y,3,0,Math.PI*2);ctx.fill();}
 }
 const coord=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*600/r.width,y:(e.clientY-r.top)*250/r.height};};
 canvas.onpointerdown=e=>{if(e.button!==0)return;const q=coord(e);let nearest=0;points.forEach((pt,i)=>{if(Math.hypot(pt.x-q.x,pt.y-q.y)<Math.hypot(points[nearest].x-q.x,points[nearest].y-q.y))nearest=i;});if((!surface||e.shiftKey)&&Math.hypot(points[nearest].x-q.x,points[nearest].y-q.y)>20)return;drag={...q,index:nearest,old:values[nearest],range,rotate:surface&&!e.shiftKey,angle:state.angle,tilt:state.tilt};canvas.setPointerCapture(e.pointerId);};
 canvas.onpointermove=e=>{if(!drag)return;const q=coord(e);if(drag.rotate){state.angle=drag.angle+(q.x-drag.x)/150;state.tilt=Math.max(.1,Math.min(1,drag.tilt+(q.y-drag.y)/200));}else if(!f.disabled)values[drag.index]=drag.old+GraphView.delta(drag.y-q.y,drag.range,surface,state);draw();};
 canvas.onpointerup=()=>{if(!drag)return;const d=drag;drag=null;if(!d.rotate&&!f.disabled)safeRun(async()=>{try{await commit([{key:f.key,index:d.index,value:values[d.index],mode:rawMode?'raw':'converted'}]);}catch(e){await refresh();throw e;}});};canvas.onpointercancel=()=>{drag=null;safeRun(refresh);};draw();
}
