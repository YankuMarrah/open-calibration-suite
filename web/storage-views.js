'use strict';
const StorageViews={
 address(f,index){
  if(!Number.isInteger(index)||index<0||index>=f.rows*f.cols)throw Error('Cell outside field');
  const row=Math.floor(index/f.cols),col=index%f.cols,cm=f.flags&4,major=f.major||(cm?f.rows:f.cols)*f.bits,minor=f.minor||f.bits;
  return f.address+(cm?col*major+row*minor:row*major+col*minor)/8;
 },
 payload(item){return item.fields.find(f=>!f.error&&f.role==='z')||item.fields.find(f=>!f.error);},
 bytes(item){const bytes=new Set();for(const f of item.fields){if(f.error)continue;for(let i=0;i<f.rows*f.cols;i++){const a=this.address(f,i);for(let b=0;b<f.bits/8;b++)bytes.add(a+b);}}return bytes;},
 page(cell,offset){
  const a=cell.address;
  if(Number.isInteger(offset)&&a>=offset&&a+cell.width<=offset+256)return offset;
  // Include unaligned words that straddle a page boundary in full.
  return Math.max(0,Math.floor(a/16)*16-64);
 },
 matches(items,address,allCells=false){const found=[];for(const item of items)for(const f of item.fields){if(f.error)continue;for(let i=0;i<f.rows*f.cols;i++){const a=this.address(f,i);if(address>=a&&address<a+f.bits/8){found.push({item,key:f.key,index:i});if(!allCells)break;}}}return found;},
 list(items){return items.map(item=>({item,field:this.payload(item)})).sort((a,b)=>(a.field?.address??Infinity)-(b.field?.address??Infinity)||a.item.title.localeCompare(b.item.title));}
};
if(typeof module!=='undefined')module.exports=StorageViews;
