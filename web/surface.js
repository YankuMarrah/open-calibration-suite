'use strict';

// Screen coordinates share GraphView's 600 × 250 picking space. Positive
// depth points towards the viewer. Z is the actual displayed value.
const BlueSurface = (() => {
 const palette=['#0f23c9','#115af1','#009aa4','#00be48','#1cef00','#9ff600','#ffe500','#ff8300','#fc2600'];
 function color(z){
  const t=Math.max(0,Math.min(1,z))*(palette.length-1),i=Math.min(palette.length-2,Math.floor(t));
  const rgb=palette.slice(i,i+2).map(s=>parseInt(s.slice(1),16));
  return 'rgb('+[16,8,0].map(k=>Math.round((rgb[0]>>k&255)*(1-t+i)+(rgb[1]>>k&255)*(t-i))).join(',')+')';
 }
 function project(x,y,z,state){
  const c=Math.cos(state.angle),s=Math.sin(state.angle),scale=state.zoom/(Math.abs(c)+Math.abs(s));
  const depth=(x-.5)*s+(y-.5)*c;
  return {x:300+((x-.5)*c-(y-.5)*s)*490*scale,
          y:122+depth*138*state.tilt*scale-(z-.5)*115*state.zoom,depth,z};
 }
 function point(index,value,f,state,lo,range){
  return project((index%f.cols)/(f.cols-1),Math.floor(index/f.cols)/(f.rows-1),(value-lo)/range,state);
 }
 function line(ctx,a,b){
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
 }
 // Interpolate height over each projected triangle. The two gradient
 // components solve dz = gx * dx + gy * dy for its two independent edges.
 function triangle(ctx,a,b,c){
  const u=b.x-a.x,v=b.y-a.y,w=c.x-a.x,h=c.y-a.y,det=u*h-v*w;
  if(Math.abs(det)<1e-6)return;
  const gx=((b.z-a.z)*h-(c.z-a.z)*v)/det,gy=((c.z-a.z)*u-(b.z-a.z)*w)/det;
  const norm=gx*gx+gy*gy;
  let paint=color(a.z);
  if(norm>1e-12){
   paint=ctx.createLinearGradient(a.x-a.z*gx/norm,a.y-a.z*gy/norm,a.x+(1-a.z)*gx/norm,a.y+(1-a.z)*gy/norm);
   palette.forEach((s,i)=>paint.addColorStop(i/(palette.length-1),s));
  }
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(c.x,c.y);ctx.closePath();
  ctx.fillStyle=ctx.strokeStyle=paint;ctx.fill();ctx.stroke();
 }
 function draw(ctx,points,f,fields,state,lo,range,width,height){
  const cos=Math.cos(state.angle),sin=Math.sin(state.angle),backX=sin>=0?0:1,backY=cos>=0?0:1;
  const pos=(x,y,z=0)=>project(x,y,z,state);
  const sx=600/width,sy=250/height;
  const fmt=n=>Number(n.toPrecision(5)).toString();
  function label(pt,text,align='center',dx=0,dy=0){
   ctx.save();ctx.translate(pt.x+dx*sx,pt.y+dy*sy);ctx.scale(sx,sy);ctx.font='11px monospace';
   ctx.fillStyle='#d9e5ff';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(text,0,0);ctx.restore();
  }
  ctx.save();ctx.lineWidth=.8*Math.min(sx,sy);ctx.strokeStyle='rgba(198,219,255,.48)';
  ctx.setLineDash([1.4*sx,2.7*sx]);
  for(const axis of ['x','y']){
   const x=axis==='x',count=x?f.cols:f.rows;
   const data=[...fields.values()].find(a=>a.role===axis&&a.values.length===count);
   const values=data&&(data.mode==='raw'&&!data.mask?data.raw:data.values);
   const edge=(t,front,z)=>x?pos(t,front?1-backY:backY,z):pos(front?1-backX:backX,t,z);
   const span=Math.abs(edge(1,true,0).x-edge(0,true,0).x)/sx;
   const ticks=Math.min(count-1,Math.floor(span/(values?60:34)));
   const divisions=Math.min(48,count-1);
   for(let i=0;i<=divisions;i++){
    const t=i/divisions;
    line(ctx,edge(t,true,0),edge(t,false,0));line(ctx,edge(t,false,0),edge(t,false,1));
   }
   for(let i=0;i<=4;i++)line(ctx,edge(0,false,i/4),edge(1,false,i/4));
   if(ticks>0&&height>=200)for(let i=x?0:1;i<=(x?ticks:ticks-1);i++){
    const j=Math.round((count-1)*i/ticks);
    label(edge(j/(count-1),true,0),fmt(values?values[j]:j),'center',0,12);
   }
   if(span>150&&height>300)label(edge(.5,true,0),axis.toUpperCase()+' · '+(values?(data.mode==='raw'?'raw':data.units||'axis'):'index'),'center',0,28);
  }
  const left=[[0,0],[1,0],[0,1],[1,1]].sort((a,b)=>pos(...a).x-pos(...b).x)[0];
  if(width>=540)for(let i=0;i<=4;i++)label(pos(...left,i/4),fmt(lo+range*i/4),'right',-6);
  ctx.setLineDash([]);ctx.strokeStyle='#adbeff';
  line(ctx,pos(...left),pos(...left,1));
  for(let i=0;i<=1;i++){line(ctx,pos(i,0),pos(i,1));line(ctx,pos(0,i),pos(1,i));}
  // Orthographic depth is monotone along both grid axes. Traversing
  // far-to-near also works when the user rotates through a quadrant.
  for(let r=0;r<f.rows-1;r++)for(let c=0;c<f.cols-1;c++){
   const i=(backY?f.rows-2-r:r)*f.cols+(backX?f.cols-2-c:c);
   const a=points[i],b=points[i+1],d=points[i+f.cols],e=points[i+f.cols+1];
   if(state.fill!==false){
    ctx.lineWidth=.85*Math.max(sx,sy);
    triangle(ctx,a,b,e);triangle(ctx,a,e,d);
   }
   if(state.mesh!==false||state.fill===false){
    ctx.lineWidth=.75*Math.min(sx,sy);
    ctx.strokeStyle=state.fill===false?'#bce6ff':'rgba(242,253,255,.49)';
    ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.lineTo(e.x,e.y);ctx.lineTo(d.x,d.y);ctx.closePath();ctx.stroke();
   }
  }
  ctx.restore();
 }
 return {color,point,project,draw,palette};
})();
if(typeof module!=='undefined')module.exports=BlueSurface;
