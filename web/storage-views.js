'use strict';
const StorageViews={
 address(f,index){
  if(!Number.isInteger(index)||index<0||index>=f.rows*f.cols)throw Error('Cell outside field');
  const row=Math.floor(index/f.cols),col=index%f.cols,cm=f.flags&4,major=f.major||(cm?f.rows:f.cols)*f.bits,minor=f.minor||f.bits;
  return f.address+(cm?col*major+row*minor:row*major+col*minor)/8;
 },
 payload(item){return item.fields.find(f=>!f.error&&f.role==='z')||item.fields.find(f=>!f.error);},
 bytes(item){const bytes=new Set();for(const f of item.fields){if(f.error)continue;for(let i=0;i<f.rows*f.cols;i++){const a=this.address(f,i);for(let b=0;b<f.bits/8;b++)bytes.add(a+b);}}return bytes;},
 selectionBytes(fields,entries){
  const result=new Set();
  for(const {key,index} of entries){
   const f=fields.get(key);
   if(!f)continue;
   const address=this.address(f,index);
   for(let b=0;b<f.bits/8;b++)result.add(address+b);
  }
  return result;
 },
 // Select in file order, independent of table order and display reversal.
 span(fields,start,end){
  const low=Math.min(start,end),high=Math.max(start,end),hits=[],seen=new Set();
  for(const f of fields){
   if(f.error)continue;
   for(let i=0;i<f.rows*f.cols;i++){
    const address=this.address(f,i),last=address+f.bits/8-1;
    if(last<low||address>high)continue;
    for(let a=address;a<=last;a++){
     if(seen.has(a))throw Error('Overlapping storage. Select cells in the table.');
     seen.add(a);
    }
    hits.push({key:f.key,index:i,address});
   }
  }
  if(!seen.has(start)||!seen.has(end))throw Error('Start and end on bytes in this map.');
  if(hits.some(m=>m.key!==hits[0].key))throw Error('Choose a range within one field.');
  return hits.sort((a,b)=>start<=end?a.address-b.address:b.address-a.address);
 },
 page(cell,offset,selection){
  const a=cell.address;
  if(selection?.size){
   let low=a,high=a+cell.width-1;
   for(const b of selection){low=Math.min(low,b);high=Math.max(high,b);}
   if(high-low<256){
    if(Number.isInteger(offset)&&low>=offset&&high<offset+256)return offset;
    return Math.max(0,Math.floor(low/16)*16-64,high-255);
   }
  }
  if(Number.isInteger(offset)&&a>=offset&&a+cell.width<=offset+256)return offset;
  // Include unaligned words that straddle a page boundary in full.
  return Math.max(0,Math.floor(a/16)*16-64);
 },
 matches(items,address,allCells=false){const found=[];for(const item of items)for(const f of item.fields){if(f.error)continue;for(let i=0;i<f.rows*f.cols;i++){const a=this.address(f,i);if(address>=a&&address<a+f.bits/8){found.push({item,key:f.key,index:i});if(!allCells)break;}}}return found;},
 list(items){return items.map(item=>({item,field:this.payload(item)})).sort((a,b)=>(a.field?.address??Infinity)-(b.field?.address??Infinity)||a.item.title.localeCompare(b.item.title));}
};
if(typeof module!=='undefined')module.exports=StorageViews;
