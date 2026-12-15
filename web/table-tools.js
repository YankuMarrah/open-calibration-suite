'use strict';
const TableTools={
  range(first,last,cols){
    const r0=Math.min(Math.floor(first/cols),Math.floor(last/cols)),r1=Math.max(Math.floor(first/cols),Math.floor(last/cols));
    const c0=Math.min(first%cols,last%cols),c1=Math.max(first%cols,last%cols),out=[];
    for(let r=r0;r<=r1;r++)for(let c=c0;c<=c1;c++)out.push(r*cols+c);
    return out;
  },
  paste(text,field,anchor,mode='converted'){
    const rows=String(text).replace(/\r\n/g,'\n').replace(/\n+$/,'').split('\n').map(line=>{const separator=line.includes('\t')?'\t':line.includes(',')?',':line.includes(';')?';':null;return separator?line.split(separator).map(v=>v.trim()):line.trim().split(/\s+/);});
    if(!rows.length||!rows[0].length||rows.some(row=>row.length!==rows[0].length))throw Error('Paste a rectangular numeric grid');
    const row0=Math.floor(anchor/field.cols),col0=anchor%field.cols;
    if(row0+rows.length>field.rows||col0+rows[0].length>field.cols)throw Error('Pasted grid exceeds this field');
    return rows.flatMap((row,r)=>row.map((text,c)=>{
      const value=Number(text);if(!text||!Number.isFinite(value))throw Error('Every pasted cell must be a finite number');
      return {key:field.key,index:(row0+r)*field.cols+col0+c,value,mode};
    }));
  },
  tsv(entries,cols){
    if(!entries.length)throw Error('Select cells first');
    const sorted=[...entries].sort((a,b)=>a.index-b.index);
    const rows=new Map();for(const e of sorted){const r=Math.floor(e.index/cols);if(!rows.has(r))rows.set(r,[]);rows.get(r).push(e);}
    const widths=[...rows.values()].map(row=>row.length);
    if(widths.some(w=>w!==widths[0])||TableTools.range(sorted[0].index,sorted.at(-1).index,cols).length!==sorted.length)throw Error('Select a complete rectangle for copying');
    return [...rows.values()].map(row=>row.map(e=>String(e.current)).join('\t')).join('\n');
  }
};
if(typeof module!=='undefined')module.exports=TableTools;

// Preview on drag, apply once on release. Simple clicks retain native input editing.
function bindRangeDrag(root, selector, read, range, apply){
 let suppress=false;
 root.addEventListener('click',event=>{
  if(!suppress||!event.detail)return;
  event.preventDefault();event.stopImmediatePropagation();suppress=false;
 },true);
 root.addEventListener('pointerdown',event=>{
  suppress=false;
  const start=event.target.closest(selector);
  if(!start||event.button!==0||event.isPrimary===false||event.pointerType==='touch')return;
  const first=read(start),id=event.pointerId;
  let last=first,preview=[],moved=false;
  const clear=()=>{for(const n of preview)n.classList.remove('range-preview');preview=[];};
  function move(e){
   if(e.pointerId!==id)return;
   const end=document.elementFromPoint(e.clientX,e.clientY)?.closest(selector);
   if(!end||!root.contains(end))return;
   const value=read(end);
   if(value===last)return;
   last=value;moved=true;suppress=true;clear();
   const included=new Set(range(first,last));
   for(const node of root.querySelectorAll(selector)){
    if(included.has(read(node))){node.classList.add('range-preview');preview.push(node);}
   }
  }
  function finish(e){
   if(e.pointerId!==id)return;
   if(e.type==='pointerup')move(e);
   clear();
   document.removeEventListener('pointermove',move,true);
   document.removeEventListener('pointerup',finish,true);
   document.removeEventListener('pointercancel',finish,true);
   if(moved&&e.type==='pointerup'&&root.isConnected)apply(first,last,event);
  }
  document.addEventListener('pointermove',move,true);
  document.addEventListener('pointerup',finish,true);
  document.addEventListener('pointercancel',finish,true);
 });
}
