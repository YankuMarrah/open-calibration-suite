'use strict';
const StorageViews={
 address(f,index){
  if(!Number.isInteger(index)||index<0||index>=f.rows*f.cols)throw Error('Cell outside field');
  const row=Math.floor(index/f.cols),col=index%f.cols,cm=f.flags&4,major=f.major||(cm?f.rows:f.cols)*f.bits,minor=f.minor||f.bits;
  return f.address+(cm?col*major+row*minor:row*major+col*minor)/8;
 },
 payload(item){return item.fields.find(f=>!f.error&&f.role==='z')||item.fields.find(f=>!f.error);},
 bytes(item){const bytes=new Set();for(const f of item.fields){if(f.error)continue;for(let i=0;i<f.rows*f.cols;i++){const a=this.address(f,i);for(let b=0;b<f.bits/8;b++)bytes.add(a+b);}}return bytes;},
 matches(items,address){const found=[];for(const item of items)for(const f of item.fields){if(f.error)continue;for(let i=0;i<f.rows*f.cols;i++){const a=this.address(f,i);if(address>=a&&address<a+f.bits/8){found.push({item,key:f.key,index:i});break;}}}return found;},
 list(items){return items.map(item=>({item,field:this.payload(item)})).sort((a,b)=>(a.field?.address??Infinity)-(b.field?.address??Infinity)||a.item.title.localeCompare(b.item.title));}
};
if(typeof module!=='undefined')module.exports=StorageViews;
