'use strict';

// Geometry is pure so the same rules can be tested without a browser.
const WindowGeometry = {
  bounds(width, height) { return {width:Math.max(320,width),height:Math.max(240,height)}; },
  clamp(rect, bounds) {
    const width=Math.min(bounds.width,Math.max(320,Number(rect.width)||480));
    const height=Math.min(bounds.height,Math.max(180,Number(rect.height)||320));
    return {x:Math.max(0,Math.min(Number(rect.x)||0,bounds.width-width)),y:Math.max(0,Math.min(Number(rect.y)||0,bounds.height-height)),width,height};
  },
  initial(item, index, bounds) {
    const data=item.fields.find(f=>f.role==='z'&&!f.error)||item.fields.find(f=>!f.error);
    const rows=data?.rows||1,cols=data?.cols||1;
    const rect={x:18+(index%8)*24,y:14+(index%8)*24,width:Math.max(390,Math.min(950,cols*76+110)),height:Math.max(270,Math.min(660,rows*37+230))};
    return this.clamp(rect,bounds);
  },
  tile(count,bounds) {
    if(!count)return [];
    const columns=Math.min(count,Math.max(1,Math.ceil(Math.sqrt(count*bounds.width/bounds.height))));
    const rows=Math.ceil(count/columns),width=Math.max(320,Math.floor(bounds.width/columns)),height=Math.max(180,Math.floor(bounds.height/rows));
    return Array.from({length:count},(_,i)=>({x:(i%columns)*width,y:Math.floor(i/columns)*height,width,height}));
  }
};
if(typeof module!=='undefined')module.exports=WindowGeometry;

function createWindowManager({host,panels,render,namespace,onActive=()=>{}}) {
  let active=null,layer=1,scope='unbound';
  const saved=new Map();
  const bounds=()=>WindowGeometry.bounds(host.clientWidth-12,host.clientHeight-12);
  function key(panel){return `ocs.window.${scope}.${panel.item.id}`;}
  function remember(panel){
    if(panel.mode!=='normal')return;
    saved.set(key(panel),panel.rect);
    try{localStorage.setItem(key(panel),JSON.stringify(panel.rect));}catch(_){}
  }
  function activePanel(){return active===null?null:panels.get(active)||null;}
  function updateList(){
    const list=document.getElementById('window-list');if(!list)return;
    list.replaceChildren();
    for(const p of panels.values()){
      const button=document.createElement('button');button.textContent=(p.item.id===active?'✓ ':'')+p.item.title+(p.mode==='minimized'?' [minimized]':'');
      button.onclick=()=>{if(p.mode==='minimized')setMode(p,'normal');activate(p);};list.append(button);
    }
  }
  function paint(panel){
    const r=panel.mode==='maximized'?{x:0,y:0,...bounds()}:panel.mode==='minimized'?{...panel.rect,width:Math.min(300,bounds().width),height:29}:panel.rect;
    Object.assign(panel.node.style,{left:r.x+'px',top:r.y+'px',width:r.width+'px',height:r.height+'px',zIndex:panel.layer||1});
    panel.node.dataset.windowMode=panel.mode;
    panel.node.classList.toggle('active-window',panel.item.id===active);
  }
  function activate(panel){
    active=panel.item.id;panel.layer=++layer;
    for(const p of panels.values())paint(p);
    updateList();onActive(panel);
  }
  function setMode(panel,mode){
    if(panel.mode==='normal')remember(panel);
    panel.mode=mode;
    if(mode==='normal')panel.rect=WindowGeometry.clamp(panel.rect,bounds());
    paint(panel);updateList();
    const maximize=panel.node.querySelector('[data-window-action="maximize"]');
    if(maximize)maximize.setAttribute('aria-pressed',String(mode==='maximized'));
  }
  function register(panel){
    let prior=saved.get(key(panel));
    if(!prior)try{prior=JSON.parse(localStorage.getItem(key(panel))||'null');}catch(_){}
    panel.rect=prior?WindowGeometry.clamp(prior,bounds()):WindowGeometry.initial(panel.item,panels.size-1,bounds());
    panel.mode='normal';panel.node.classList.add('managed-window');
    panel.node.addEventListener('pointerdown',()=>activate(panel));
    panel.node.addEventListener('focusin',()=>activate(panel));
    activate(panel);
  }
  function gesture(panel,handle,edges){
    handle.addEventListener('pointerdown',event=>{
      if(event.button!==0||event.target.closest('button')||panel.mode!=='normal')return;
      event.preventDefault();activate(panel);
      const start={x:event.clientX,y:event.clientY,...{rect:{...panel.rect}}};
      handle.setPointerCapture(event.pointerId);
      const move=e=>{
        const dx=e.clientX-start.x,dy=e.clientY-start.y,r={...start.rect};
        if(!edges){r.x+=dx;r.y+=dy;}
        else{
          if(edges.includes('e'))r.width+=dx;
          if(edges.includes('s'))r.height+=dy;
          if(edges.includes('w')){r.x+=dx;r.width-=dx;}
          if(edges.includes('n')){r.y+=dy;r.height-=dy;}
          if(r.width<320){if(edges.includes('w'))r.x=start.rect.x+start.rect.width-320;r.width=320;}
          if(r.height<180){if(edges.includes('n'))r.y=start.rect.y+start.rect.height-180;r.height=180;}
        }
        panel.rect=WindowGeometry.clamp(r,bounds());paint(panel);
      };
      const finish=()=>{handle.removeEventListener('pointermove',move);handle.removeEventListener('pointerup',finish);handle.removeEventListener('pointercancel',finish);remember(panel);};
      handle.addEventListener('pointermove',move);handle.addEventListener('pointerup',finish);handle.addEventListener('pointercancel',finish);
    });
  }
  function bind(panel,title){
    gesture(panel,title,null);title.ondblclick=e=>{if(!e.target.closest('button'))setMode(panel,panel.mode==='maximized'?'normal':'maximized');};
    for(const edge of ['n','s','e','w','ne','nw','se','sw']){
      const grip=document.createElement('div');grip.className='resize-grip grip-'+edge;grip.setAttribute('aria-hidden','true');panel.node.append(grip);gesture(panel,grip,edge);
    }
    paint(panel);
  }
  function close(panel){panel.graphObserver?.disconnect();remember(panel);panel.node.remove();panels.delete(panel.item.id);active=null;const next=[...panels.values()].pop();if(next)activate(next);else{updateList();onActive(null);}}
  function arrange(layout){
    const list=[...panels.values()],b=bounds(),rects=layout==='tile'?WindowGeometry.tile(list.length,b):null;
    list.forEach((p,i)=>{p.mode='normal';p.rect=rects?rects[i]:WindowGeometry.clamp({...p.rect,x:(i%8)*26,y:(i%8)*26},b);paint(p);remember(p);});updateList();
  }
  function next(){const list=[...panels.values()];if(list.length){const index=list.findIndex(p=>p.item.id===active);const p=list[(index+1)%list.length];if(p.mode==='minimized')setMode(p,'normal');activate(p);}}
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{
    for(const p of panels.values())if(p.mode==='maximized')paint(p);
  }).observe(host);
  window.addEventListener('resize',()=>{for(const p of panels.values()){p.rect=WindowGeometry.clamp(p.rect,bounds());paint(p);}});
  return {setRect(panel,rect){panel.rect=WindowGeometry.clamp(rect,bounds());remember(panel);paint(panel);},register,bind,activate,activePanel,setMode,close,arrange,next,updateList,setScope(value){scope=String(value);active=null;updateList();},closeAll(){for(const p of [...panels.values()])close(p);}};
}
