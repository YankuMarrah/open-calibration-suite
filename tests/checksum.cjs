'use strict';
const assert=require('node:assert/strict'),crypto=require('node:crypto');require('../web/checksum.js');
assert.equal(ME75Checksum.hex(ME75Checksum.md5(new TextEncoder().encode('abc'))),'900150983cd24fb0d6963f7d28e17f72');
const seed=new Uint8Array(128);const profile={size:128,id:'synthetic-word-sum',mutable:[[0,1],[100,107]],records:[{name:'Synthetic checksum',offset:100,width:8,ranges:[[0,15]]}],boot_whitelist:[]};
const engine=ME75Checksum.create(profile,seed),input=seed.slice();input[0]=5;
const verification=engine.verify(input);assert.equal(verification.checks[0].calculated,5);assert.equal(verification.checks[0].ok,false);assert.equal(input[100],0);
const forbidden=input.slice();forbidden[2]=1;assert.throws(()=>engine.repair(forbidden),/refused/);assert.throws(()=>engine.guard(new Uint8Array(129)),/profile/);assert.throws(()=>ME75Checksum.create(profile,new Uint8Array(1)),/length/);
console.log('PASS: MD5 known answer, synthetic sum verification, preservation, size and protected-byte refusals');

const fs=require('node:fs'),vm=require('node:vm');
const context=vm.createContext({ME75Checksum});
vm.runInContext(fs.readFileSync('web/latest-project.js','utf8'),context);
const guard=context.projectEngine({...profile,mutable_bit_masks:[{address:0,mask:3}]},seed);
const allowed=seed.slice();allowed[0]=3;assert.equal(guard.verify(allowed).checks[0].calculated,3);
for(const method of ['verify','repair'])assert.throws(()=>guard[method](input),/Protected bits/);
for(const masks of [[],[{address:0,mask:0}],[{address:12,mask:1}],[{address:1,mask:1},{address:1,mask:2}]])
 assert.throws(()=>context.projectEngine({...profile,mutable_bit_masks:masks},seed),/guard/);
const item={sourceId:'0x10',fields:[{role:'z'},{role:'y'}],description:'Synthetic',warnings:[]};
context.annotateProject({items:[item],warnings:[]},{reviews:{16:['z']},revision:1,note:'Demo'});
assert.match(item.description,/Storage review · z/);assert.match(item.warnings[0],/unverified.* y/i);
console.log('PASS: project-specific masks, protected repair refusals and per-field review labels');
