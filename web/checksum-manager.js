'use strict';

function initializeChecksumManager(){
 const dialog=$('checksum-dialog'),body=$('cm-content'),indicator=$('checksum-status'),input=$('profile');
 const hex=(n,width=8)=>Number.isInteger(n)?'0x'+n.toString(16).toUpperCase().padStart(width,'0'):'—';
 const count=report=>{const s=ChecksumAudit.summary(report);return s.passed+' / '+s.total;};
 let identity,seed,binding,audit,current,issue,receipt,draft,prepared,selected,registrationError;
 let page='Results',filter='All';
 function error(message){
  $('cm-error').hidden=!message;$('cm-error').textContent=message||'';
 }
 function run(fn){
  return safeRun(async()=>{error();try{await fn();}catch(e){error(e.message);status(e.message);}});
 }
 function button(label,fn,disabled=false){
  const b=el('button',label);b.type='button';b.disabled=disabled;b.onclick=()=>run(fn);return b;
 }
 function line(...children){const row=el('div',undefined,'cm-line');row.append(...children);return row;}
 function note(text,warn=false){return el('div',text,warn?'cm-note cm-warn':'cm-note');}
 function details(pairs){
  const dl=el('dl',undefined,'cm-properties');
  for(const [label,value]of pairs)dl.append(el('dt',label),el('dd',value));
  return dl;
 }
 function table(headings,rows){
  const scroll=el('div',undefined,'cm-scroll'),grid=el('table'),head=el('thead'),tr=el('tr'),tbody=el('tbody');
  for(const name of headings)tr.append(el('th',name));
  head.append(tr);
  for(const values of rows){
   const row=el('tr');
   for(const value of values){
    const cell=el('td',value);
    if(['Failed','Already failed','New failure'].includes(value))cell.className='cm-warn';
    if(['Pass','Resolved','Match'].includes(value))cell.className='cm-good';
    row.append(cell);
   }
   tbody.append(row);
  }
  grid.append(head,tbody);scroll.append(grid);return scroll;
 }
 function updateIndicator(){
  const state=!identity?'No BIN':issue?'Blocked':!binding?'No profile':!current?'Unchecked':
    current.ok?'Passed':count(current)+' passed';
  indicator.textContent='Checksums · '+state;
  indicator.dataset.result=issue||current&&!current.ok?'warn':current?.ok?'good':'none';
  indicator.title=issue||'Open Checksum Manager';
  input.disabled=!identity||!!binding?.revision||!!registrationError;
 }
 function reset(){
  identity=seed=binding=audit=current=issue=receipt=draft=prepared=registrationError=null;
  selected='Working';page='Results';filter='All';input.value='';
  if(dialog.open)dialog.close();
  body.replaceChildren();updateIndicator();
 }
 function setBinding(candidate){
  const approved=ChecksumAudit.create(seed,identity,candidate);
  audit=approved;binding=candidate;
  if(receipt)update(receipt);
 }
 async function load(bytes,name,definition,project){
  reset();
  seed=bytes;
  identity={bin:await sha(bytes),xdf:definition.sha256,size:bytes.length,name};
  try{
   if(!project){
    const {match}=await api('checksum-profile');
    if(match)project=await registeredProfile(match,bytes,definition.sha256);
   }
   if(project)setBinding(project);
  }catch(e){registrationError=issue=e.message;}
  updateIndicator();
  return project&&binding?project:null;
 }
 function update(next){
  if(!identity)return;
  receipt=next;current=null;prepared=null;issue=registrationError;
  if(audit)try{current=audit.verify(receipt);}catch(e){issue=e.message;}
  updateIndicator();
 }
 async function verify(){
  const next=await api('receipt');
  update(next);
  if(audit&&current)try{await audit.snapshot(next,sha);}catch(e){issue=e.message;current=null;updateIndicator();}
 }
 function go(name){page=name;if(name!=='Export')prepared=null;render();}
 function show(){
  return run(async()=>{
   if(identity&&audit)await verify();
   page=identity&&binding?'Results':'Profiles';
   selected='Working';filter=current&&!current.ok?'Failures':'All';
   render();if(!dialog.open)dialog.showModal();
  });
 }
 function picker(){
  // Keep the native chooser in the user gesture, including on Safari.
  const b=button('Import validated profile…',null,input.disabled);
  b.onclick=()=>input.click();return b;
 }
 function profiles(){
  body.append(note('Bosch ME7.5 · Exact-build support. Other firmware remains available for editing without checksum correction.'));
  if(!identity){
   body.append(note('Open a BIN and XDF or choose Open latest project to check for an exact match.'));
   return;
  }
  body.append(details([['Original BIN',identity.name],['Size',identity.size.toLocaleString()+' bytes'],
   ['BIN SHA-256',identity.bin],['XDF SHA-256',identity.xdf],
   ['Active profile',binding?.profile.id||'None'],
   ['Source',binding?.revision?'Registered project v'+binding.revision:binding?'Validated manual import · v37':'No exact registered match']]));
  if(binding){
   const profile=binding.profile;
   body.append(details([['Profile SHA-256',binding.profileHash],['Editable ranges',profile.mutable.length],
    ['Protected bit masks',profile.mutable_bit_masks?.length||0],['Verification',audit.baseline.ok?'Passed':'Original signature failed']]));
  }
  if(!binding?.revision)body.append(note('Manual import accepts only the independently validated v37 JSON and its exact original. Drafts cannot enable repair.'));
  body.append(line(picker(),button('Create profile draft…',()=>go('Draft')),button('View results',()=>go('Results'),!binding)));
 }
 function draftPage(){
  const family=el('input'),software=el('input'),notes=el('textarea'),file=el('input');
  file.type='file';file.accept='.json';file.hidden=true;
  family.value=draft?.family||'Bosch ME7.5';software.value=draft?.software||binding?.profile.id||'';
  family.maxLength=60;software.maxLength=100;notes.maxLength=2000;notes.value=draft?.notes||'';
  notes.placeholder='Describe known coverage, checksum types, write destinations and independent test evidence.';
  const form=el('div',undefined,'cm-draft');
  for(const [text,control]of [['ECU family',family],['Software identifier',software],['Review notes',notes]]){
   const label=el('label',text);label.append(control);form.append(label);
  }
  const open=button('Load draft…');open.onclick=()=>file.click();
  file.onchange=()=>run(async()=>{
   const f=file.files[0];file.value='';if(!f)return;
   if(f.size>32768)throw Error('Draft is too large.');
   draft=ChecksumAudit.readDraft(identity,JSON.parse(await f.text()));render();
  });
  const review=button('Review draft…',()=>{
   draft=ChecksumAudit.draft(identity,{family:family.value,software:software.value,notes:notes.value});
   go('Review');
  });
  body.append(note('1 / 2 · Identify this original. The draft records the BIN and XDF fingerprints plus your notes. It cannot run a checksum or change the active profile.'),form,file,line(open,review));
 }
 function review(){
  body.append(note('2 / 2 · Unvalidated profile draft',true),details([['Family',draft.family],['Software',draft.software],
   ['BIN SHA-256',draft.base_sha256],['XDF SHA-256',draft.xdf_sha256],['Notes',draft.notes||'—']]),
   note('Before activation, a developer must validate the algorithm, coverage, permitted edits, output locations and protected bits against an independent checker. This file contains no keys, BIN data or active checksum rules.'),
   line(button('Back',()=>go('Draft')),button('Export draft JSON',()=>download(JSON.stringify(draft,null,2),'checksum-profile-draft.json','application/json'))));
 }
 function results(){
  if(!binding){profiles();return;}
  const basis=audit.baseline,report=selected==='Working'?current:basis;
  const controls=line();
  for(const [name,r]of [['Original',basis],['Working',current]]){
   const b=button(name+' · '+(r?count(r):'Blocked'),()=>{selected=name;filter=r&&!r.ok?'Failures':'All';render();});
   b.setAttribute('aria-pressed',String(name===selected));controls.append(b);
  }
  body.append(controls);
  if(report){
   const list=ChecksumAudit.rows(basis,report),summary=ChecksumAudit.summary(report);
   const failures=list.filter(c=>!c.ok);
   const message=failures.length?failures.slice(0,3).map(c=>c.name+' · '+c.state.toLowerCase()).join('  /  ')+(failures.length>3?' + '+(failures.length-3)+' more':''):'All measured checks passed.';
   body.append(note(message,!!failures.length));
   const select=el('select');select.setAttribute('aria-label','Filter checksum results');
   for(const name of ['All','Failures','New failures'])select.append(el('option',name));
   select.value=filter;select.onchange=()=>{filter=select.value;render();};
   body.append(line(el('strong','Measured checks'),select,el('span',summary.passed+' passed · '+failures.length+' failed')));
   const visible=list.filter(c=>filter==='All'||(filter==='Failures'?!c.ok:c.state==='New failure'));
   if(visible.length){
    body.append(table(['Check','File offset','Stored','Calculated','Inverse','Result'],visible.map(c=>[
     c.name,hex(c.offset,6),hex(c.stored),hex(c.calculated),hex(c.inverse),c.state])));
    body.append(note('Paired checks include the stored inverse word. Signature verification has no numeric sum.'));
   }else body.append(note('No matching checks.'));
   const boot=el('details',undefined,'cm-boot');
   boot.append(el('summary','Boot descriptors · '+summary.matched+' / '+summary.descriptors+' match · whitelist only'),
    note('Matches pinned descriptor bytes. This does not measure boot ROM.'),
    table(['File offset','Descriptor'],report.boot.map(b=>[hex(b.offset,6),b.ok?'Match':'Failed'])));
   body.append(boot);
  }
  body.append(line(button('Verify again',async()=>{await verify();selected='Working';filter=current?.ok?'All':'Failures';render();}),
   button('Export report',()=>{
    const data={format:'ocs-checksum-report-1',profile:binding.profile.id,profile_sha256:binding.profileHash,
     original_sha256:identity.bin,working_sha256:receipt.edited_sha256,xdf_sha256:identity.xdf,original:basis,working:current,refusal:issue};
    download(JSON.stringify(data,null,2),'checksum-report.json','application/json');
   }),button('Review repair copy…',prepare,!current||current.ok||!!issue)));
  body.append(note('Verification is read-only. A repaired copy may use a replacement key. Passing checks does not establish flash readiness.'));
 }
 async function prepare(){
  const fresh=await api('receipt');
  const copy=await audit.preview(fresh,sha,receipt.edited_sha256);
  if(!dialog.open)return;
  prepared=copy;
  go('Export');
 }
 function exportPage(){
  const copy=prepared,r=copy.receipt,name=identity.name.replace(/\.bin$/i,'')+'-edited-checksummed.bin';
  const save=button('Download repaired BIN',async()=>{
   await audit.snapshot(await api('receipt'),sha,r.edited_sha256);
   if(await sha(copy.bytes)!==r.output_sha256)throw Error('Copy verification expired. Verify again.');
   if(!dialog.open||prepared!==copy||save.disabled)return;
   download(copy.bytes,name);
   status('Separate BIN download requested · working BIN unchanged');
  });
  body.append(note('Preview only · '+r.checksum_changes.length+' bytes would change in the separate copy. The original, working BIN and undo history stay unchanged.'),
   details([['Output',name],['Measured checks',count(r.checksum_before)+' → '+count(r.checksum_verification)],
    ['Output SHA-256',r.output_sha256]]));
  if(r.rsa_resigned){
   body.append(note('This copy replaces the RSA signature using a non-factory key. Passing verification does not restore the factory signature or prove ECU acceptance.',true));
   const label=el('label'),accept=el('input');accept.type='checkbox';save.disabled=true;
   accept.onchange=()=>save.disabled=!accept.checked;
   label.append(accept,document.createTextNode(' I understand this copy uses a replacement key.'));body.append(label);
  }
  body.append(table(['File offset','Working','Copy'],r.checksum_changes.map(c=>[hex(c.address,6),hex(c.before,2),hex(c.after,2)])),
   line(button('Back to results',()=>go('Results')),button('Download receipt',()=>download(JSON.stringify(r,null,2),'checksum-edit-receipt.json','application/json')),save));
 }
 function render(){
  body.replaceChildren();error();
  const tabs=line();
  for(const name of ['Results','Profiles','Draft']){
   const b=button(name==='Draft'?'Profile draft':name,()=>go(name),name==='Results'?!binding:!identity);
   b.setAttribute('aria-pressed',String(page===name||name==='Draft'&&page==='Review'));tabs.append(b);
  }
  if(binding)tabs.append(el('span','ME7.5 · '+binding.profile.id,'cm-id'));
  body.append(tabs);
  if(issue)body.append(note('Checksum verification blocked · '+issue,true));
  ({Results:results,Profiles:profiles,Draft:draftPage,Review:review,Export:exportPage})[page]();
 }
 input.onchange=()=>{
  const file=input.files[0];input.value='';if(!file)return;
  run(async()=>{
   if(!identity||binding?.revision||registrationError)throw Error('Manual profile unavailable for this workspace.');
   if(file.size>2*1024*1024)throw Error('Checksum profile too large.');
   const bytes=new Uint8Array(await file.arrayBuffer()),profileHash=await sha(bytes);
   if(profileHash!==ChecksumAudit.legacyHash)throw Error('Unrecognized profile. Import the validated v37 file or use Profile draft for notes.');
   const profile=JSON.parse(new TextDecoder().decode(bytes));
   if(await sha(seed)!==profile.base_sha256)throw Error('Profile does not match the original BIN.');
   setBinding({profile,profileHash,engine:ME75Checksum.create(profile,seed)});
   await verify();updateCommandStates();go('Results');
   if(!dialog.open)dialog.showModal();
  });
 };
 dialog.addEventListener('close',()=>{if(!dialog.open){prepared=null;body.replaceChildren();}});
 $('checksum').onclick=indicator.onclick=show;
 reset();
 return {load,update,reset};
}
