'use strict';
// Layout files contain presentation state only, never calibration values or file paths.
const WorkspaceLayout={
 capture(definition,panels,active){
  return this.validate({format:'ocs-layout',version:1,definition:definition.sha256,active:active&&!active.utility?active.item.id:null,windows:[...panels.values()].filter(p=>!p.utility).map(p=>({id:p.item.id,rect:{...p.rect},mode:p.mode,showGraph:!!p.showGraph,linked:!!p.linked,graphs:[...p.graphs].filter(([key])=>!key.endsWith(':raw')).map(([key,state])=>({key,angle:state.angle,tilt:state.tilt,zoom:state.zoom??1,original:state.original!==false,comparison:state.comparison!==false,allComparisons:!!state.allComparisons,hiddenSlots:state.hiddenSlots||[]}))}))},definition);
 },
 parse(text,definition){if(typeof text!=='string'||text.length>1024*1024)throw Error('Layout exceeds 1 MiB');let value;try{value=JSON.parse(text);}catch(_){throw Error('Invalid layout JSON');}return this.validate(value,definition);},
 validate(data,definition){
  if(!data||data.format!=='ocs-layout'||data.version!==1)throw Error('Unsupported layout format/version');
  if(data.definition!==definition.sha256)throw Error('Layout belongs to a different XDF; choose the exact definition first');
  if(!Array.isArray(data.windows)||data.windows.length>128)throw Error('Layout requires at most 128 windows');
  const items=new Map(definition.items.map(i=>[i.id,i])),seen=new Set();
  const finite=(v,lo,hi)=>typeof v==='number'&&Number.isFinite(v)&&v>=lo&&v<=hi;
  const windows=data.windows.map(w=>{
   if(!w||!items.has(w.id)||seen.has(w.id))throw Error('Unknown or duplicate parameter in layout');seen.add(w.id);
   if(!['normal','minimized','maximized'].includes(w.mode)||typeof w.showGraph!=='boolean')throw Error('Invalid window mode');
   if(!w.rect||!['x','y','width','height'].every(k=>finite(w.rect[k],k==='width'||k==='height'?1:-100000,100000)))throw Error('Invalid window geometry');
   if(!Array.isArray(w.graphs)||w.graphs.length>64)throw Error('Invalid graph settings');
   if(w.linked!==undefined&&typeof w.linked!=='boolean')throw Error('Invalid linked view setting');
   if(w.linked&&!items.get(w.id).fields.some(f=>!f.error&&f.role==='z'&&f.rows*f.cols>1))throw Error('Linked view requires a map or curve');
   const fields=new Set(items.get(w.id).fields.map(f=>f.key)),keys=new Set();
   const graphs=w.graphs.map(g=>{if(!g||!fields.has(g.key)||keys.has(g.key)||!finite(g.angle,-10000,10000)||!finite(g.tilt,.1,1)||!finite(g.zoom,.4,1.6)||typeof g.original!=='boolean'||typeof g.comparison!=='boolean')throw Error('Invalid graph settings');if(g.allComparisons!==undefined&&typeof g.allComparisons!=='boolean'||g.hiddenSlots!==undefined&&(!Array.isArray(g.hiddenSlots)||g.hiddenSlots.length>4||g.hiddenSlots.some(s=>!Number.isInteger(s)||s<1||s>4)||new Set(g.hiddenSlots).size!==g.hiddenSlots.length))throw Error('Invalid comparison overlay settings');keys.add(g.key);return{key:g.key,angle:g.angle,tilt:g.tilt,zoom:g.zoom,original:g.original,comparison:g.comparison,allComparisons:!!g.allComparisons,hiddenSlots:[...(g.hiddenSlots||[])]};});
   return{id:w.id,rect:{x:w.rect.x,y:w.rect.y,width:w.rect.width,height:w.rect.height},mode:w.mode,showGraph:w.showGraph,linked:!!w.linked,graphs};
  });
  if(data.active!==null&&!seen.has(data.active))throw Error('Invalid active window');
  return{format:'ocs-layout',version:1,definition:definition.sha256,active:data.active,windows};
 }
};
if(typeof module!=='undefined')module.exports=WorkspaceLayout;
