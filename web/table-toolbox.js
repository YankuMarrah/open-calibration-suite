'use strict';

// Transformations operate on a snapshot. No routine writes bytes; every result
// must pass the backend's existing storage checks through a preview transaction.
const TableToolbox = {
  values(field) { return field.mode==='raw'&&!field.mask?field.raw:field.values; },
  transform(field, entries, operation, operand=1) {
    if(field.disabled)throw Error('This field does not support editing');
    if(!entries.length)throw Error('Select cells first');
    const selected=[...new Set(entries.map(e=>e.index))].sort((a,b)=>a-b);
    if(selected.some(i=>!Number.isInteger(i)||i<0||i>=field.rows*field.cols))throw Error('Selection is outside this field');
    const values=this.values(field),changes=[];
    if(!Number.isFinite(Number(operand)))throw Error('Enter a finite operand');
    const factor=Number(operand);
    const interpolation=['interpolate-x','interpolate-y','interpolate-xy'].includes(operation),smooth=operation==='smooth';
    let rect;
    if(interpolation||smooth){
      const rows=selected.map(i=>Math.floor(i/field.cols)),cols=selected.map(i=>i%field.cols);
      rect={r0:Math.min(...rows),r1:Math.max(...rows),c0:Math.min(...cols),c1:Math.max(...cols)};
      if((rect.r1-rect.r0+1)*(rect.c1-rect.c0+1)!==selected.length)throw Error('Select a complete rectangle for interpolation or smoothing');
      if(operation!=='interpolate-y'&&rect.c1===rect.c0)throw Error('Select at least two columns');
      if(operation!=='interpolate-x'&&rect.r1===rect.r0)throw Error('Select at least two rows');
      if(smooth&&(rect.r1-rect.r0<2||rect.c1-rect.c0<2))throw Error('Smoothing needs a rectangle of at least 3 × 3');
      if(smooth&&(factor<0||factor>1))throw Error('Smoothing strength must be between 0 and 1');
    }
    if(operation==='divide'&&factor===0)throw Error('Cannot divide by zero');
    if(operation==='copy-compare'&&!field.comparison)throw Error('Load a comparison BIN first');
    const at=(r,c)=>values[r*field.cols+c];
    for(const index of selected){
      const before=values[index],r=Math.floor(index/field.cols),c=index%field.cols;let value;
      switch(operation){
        case 'set':value=factor;break;
        case 'add':value=before+factor;break;
        case 'multiply':value=before*factor;break;
        case 'divide':value=before/factor;break;
        case 'percent':value=before*(1+factor/100);break;
        case 'copy-compare':value=field.mode==='raw'&&!field.mask?field.comparison.raw[index]:field.comparison.values[index];break;
        case 'interpolate-x':value=at(r,rect.c0)+(at(r,rect.c1)-at(r,rect.c0))*(c-rect.c0)/(rect.c1-rect.c0);break;
        case 'interpolate-y':value=at(rect.r0,c)+(at(rect.r1,c)-at(rect.r0,c))*(r-rect.r0)/(rect.r1-rect.r0);break;
        case 'interpolate-xy':{
          const x=(c-rect.c0)/(rect.c1-rect.c0),y=(r-rect.r0)/(rect.r1-rect.r0);
          value=at(rect.r0,rect.c0)*(1-x)*(1-y)+at(rect.r0,rect.c1)*x*(1-y)+at(rect.r1,rect.c0)*(1-x)*y+at(rect.r1,rect.c1)*x*y;break;
        }
        case 'smooth':{
          if(r===rect.r0||r===rect.r1||c===rect.c0||c===rect.c1){value=before;break;}
          let sum=0;for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++)sum+=at(r+dr,c+dc);
          value=before*(1-factor)+sum/9*factor;break;
        }
        default:throw Error('Unknown table operation');
      }
      if(!Number.isFinite(value))throw Error('Operation produced a non-finite value');
      changes.push({key:field.key,index,value,mode:field.mode||'converted'});
    }
    return changes;
  },
  navigate(index,key,rows,cols,reverseRows=false,reverseColumns=false){
    let r=Math.floor(index/cols),c=index%cols;
    if(key==='ArrowLeft')c+=reverseColumns?1:-1;
    else if(key==='ArrowRight')c+=reverseColumns?-1:1;
    else if(key==='ArrowUp')r+=reverseRows?1:-1;
    else if(key==='ArrowDown'||key==='Enter')r+=reverseRows?-1:1;
    else if(key==='Home')c=reverseColumns?cols-1:0;
    else if(key==='End')c=reverseColumns?0:cols-1;
    else return index;
    return Math.max(0,Math.min(rows-1,r))*cols+Math.max(0,Math.min(cols-1,c));
  }
};
if(typeof module!=='undefined')module.exports=TableToolbox;
