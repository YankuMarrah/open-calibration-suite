'use strict';

// The engine is supplied only by a hash-pinned loader. A draft is never an engine.
const ChecksumAudit=(()=>{
 const legacyHash='35e8457c60bc0fa19f170f80bad326f80d96a787a8ec0382dd9939aa9934189b';
 function checkBaseline(result){
  if(result.boot.some(b=>!b.ok))throw Error('Original boot descriptor mismatch. Profile refused.');
  const failed=result.checks.filter(c=>!c.ok);
  if(!result.checks.length||failed.length>1||failed.some(c=>c.name!=='RSA/MD5 signature'))
   throw Error('Unexpected original checksum failure. Revalidate this project.');
 }
 function summary(report){
  const count=rows=>rows.filter(row=>row.ok).length;
  return {passed:count(report.checks),total:report.checks.length,matched:count(report.boot),descriptors:report.boot.length};
 }
 function rows(baseline,working){
  return working.checks.map((check,i)=>{
   const prior=baseline.checks[i];
   if(!prior||prior.name!==check.name||prior.offset!==check.offset)throw Error('Checksum records changed');
   const state=check.ok?(prior.ok?'Pass':'Resolved'):(prior.ok?'New failure':'Already failed');
   return {...check,original:prior,state};
  });
 }
 function create(seed,identity,binding){
  const {profile,engine}=binding;
  if(profile.base_sha256!==identity.bin||profile.size!==seed.length)
   throw Error('Exact original BIN required. Checksum profile refused.');
  const baseline=engine.verify(seed);
  checkBaseline(baseline);
  const destination=i=>profile.records.some(r=>i>=r.offset&&i<r.offset+r.width);
  function checkIdentity(receipt){
   if(receipt.original_sha256!==identity.bin||receipt.xdf_sha256!==identity.xdf)
    throw Error('The open project changed. Reopen the files before checking.');
  }
  // Each edit receipt is a complete diff against the original, including undo/redo.
  function working(receipt){
   checkIdentity(receipt);
   const bytes=seed.slice();
   const seen=new Set();
   for(const {address,before,after} of receipt.changes){
    if(!Number.isSafeInteger(address)||address<0||address>=bytes.length||seen.has(address)||bytes[address]!==before||
       !Number.isInteger(after)||after<0||after>255)throw Error('Invalid working byte in edit receipt');
    if(destination(address))throw Error('A checksum destination was edited. Undo that edit before repair.');
    seen.add(address);bytes[address]=after;
   }
   return bytes;
  }
  function verify(receipt){return engine.verify(working(receipt));}
  async function snapshot(receipt,hash,expected){
   const bytes=working(receipt);
   if(await hash(bytes)!==receipt.edited_sha256||expected&&expected!==receipt.edited_sha256)
    throw Error('Working BIN changed. Verify again before export.');
   return bytes;
  }
  async function preview(receipt,hash,expected){
   const bytes=await snapshot(receipt,hash,expected);
   const before=engine.verify(bytes);
   if(before.ok)throw Error('All checks passed. No repair needed.');
   const result=engine.repair(bytes.slice());
   const after=engine.verify(result.bytes);
   if(!after.ok||result.bytes.length!==bytes.length)throw Error('Repaired copy failed verification');
   const changes=[];
   for(let i=0;i<bytes.length;i++)if(bytes[i]!==result.bytes[i]){
    if(!destination(i))throw Error('Unexpected repair destination');
    changes.push({address:i,before:bytes[i],after:result.bytes[i]});
   }
   if(!changes.length)throw Error('Repair produced no changes');
   return {bytes:result.bytes,receipt:{...receipt,checksum_recalculated:true,checksum_profile:profile.id,
    profile_sha256:binding.profileHash,checksum_changes:changes,checksum_before:before,checksum_verification:after,
    rsa_resigned:!!result.rsa_resigned,output_sha256:await hash(result.bytes)}};
  }
  return {baseline,verify,snapshot,preview};
 }
 function draft(identity,details){
  const clean=(s,max)=>{
   if(typeof s!=='string'||s.length>max||!s.trim())throw Error('Supply a valid family and software identifier.');
   return s.trim();
  };
  return {format:'ocs-checksum-draft-1',state:'unvalidated',family:clean(details.family,60),
   software:clean(details.software,100),size:identity.size,base_sha256:identity.bin,xdf_sha256:identity.xdf,
   notes:typeof details.notes==='string'?details.notes.slice(0,2000):''};
 }
 function readDraft(identity,input){
  if(input.format!=='ocs-checksum-draft-1'||input.state!=='unvalidated'||input.size!==identity.size||
     input.base_sha256!==identity.bin||input.xdf_sha256!==identity.xdf)
   throw Error('This draft does not match the loaded XDF and original BIN.');
  return draft(identity,input);
 }
 return {legacyHash,checkBaseline,summary,rows,create,draft,readDraft};
})();
if(typeof module!=='undefined')module.exports=ChecksumAudit;
