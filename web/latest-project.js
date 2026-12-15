'use strict';

// The published manifest contains hashes and data. No project-supplied code runs.
function projectEngine(profile, seed) {
  const engine = ME75Checksum.create(profile, seed);
  const seen = new Set();
  if (!Array.isArray(profile.mutable_bit_masks) || !profile.mutable_bit_masks.length)
    throw Error('Missing project bit guards');
  const guards = profile.mutable_bit_masks.map(({address,mask}) => {
    if (!Number.isSafeInteger(address) || address < 0 || address >= seed.length ||
        !Number.isInteger(mask) || mask < 1 || mask > 255 || seen.has(address) ||
        !profile.mutable.some(([lo,hi]) => address >= lo && address <= hi))
      throw Error('Invalid project bit guard');
    seen.add(address);
    return {address,mask,original:seed[address]};
  });
  function check(bytes) {
    for (const g of guards) {
      if ((bytes[g.address] ^ g.original) & (~g.mask & 255))
        throw Error('Protected bits changed at 0x' + g.address.toString(16) + '. Checksum repair refused.');
    }
  }
  return {
    verify(bytes) { check(bytes); return engine.verify(bytes); },
    repair(bytes) { check(bytes); const result=engine.repair(bytes); check(result.bytes); return result; }
  };
}

async function fetchLatestProject() {
  const bundle = await api('latest-project');
  const bytes = {};
  for (const key of ['xdf','bin','profile']) {
    bytes[key] = unbase64(bundle[key]);
    if (await sha(bytes[key]) !== bundle.sha256[key]) throw Error('Project hash mismatch');
  }
  const profile = JSON.parse(new TextDecoder().decode(bytes.profile));
  if (profile.base_sha256 !== bundle.sha256.bin) throw Error('Wrong original for checksum profile');
  const engine = projectEngine(profile, bytes.bin);
  const failures = engine.verify(bytes.bin).checks.filter(c => !c.ok).map(c => c.name);
  if (failures.length && (failures.length !== 1 || failures[0] !== 'RSA/MD5 signature'))
    throw Error('Unexpected original checksum failure. Revalidate this project.');
  const note = failures.length ? 'Original check failed · ' + failures.join(', ') : 'Original checks passed';
  return {
    xdf:new File([bytes.xdf],bundle.names.xdf), bin:new File([bytes.bin],bundle.names.bin),
    project:{revision:bundle.revision, profile, engine, note, reviews:bundle.reviews}
  };
}

function annotateProject(definition, project) {
  definition.warnings.unshift('Project v'+project.revision+' · '+project.note);
  for (const item of definition.items) {
    const reviewed = project.reviews[String(Number(item.sourceId))] || [];
    const roles = item.fields.filter(f => !f.error).map(f => f.role);
    const missing = roles.filter(r => !reviewed.includes(r));
    const known = roles.filter(r => reviewed.includes(r));
    item.description = 'Storage review · '+(known.join(', ') || 'no reviewed fields')+'\n\n'+item.description;
    if (missing.length) item.warnings.push('Unverified in the project edit policy · '+missing.join(', '));
  }
}
