"""Bounded, read-only candidate metadata inspection; not an OLS format decoder."""
import hashlib,re

def inspect_ols(data):
    if not isinstance(data,bytes) or not 1<=len(data)<=32*1024*1024:
        raise ValueError('Project inspection requires 1 byte to 32 MiB')
    candidates=[];seen=set();total=0
    # Some legacy projects contain u32-LE length-prefixed, NUL-terminated symbols.
    # This heuristic proves neither a map record nor its storage/engineering meaning.
    for match in re.finditer(rb'[A-Z][A-Z0-9_]{2,31}\x00',data):
        at=match.start();name=match.group()[:-1]
        if at<4 or int.from_bytes(data[at-4:at],'little')!=len(name):continue
        if name in seen:continue
        seen.add(name);total+=1
        if len(candidates)<200:candidates.append({'symbol':name.decode('ascii'),'container_offset':at})
    return {'size':len(data),'sha256':hashlib.sha256(data).hexdigest(),'candidate_symbols':candidates,'candidate_count':total,'truncated':total>len(candidates),'editable_import':False,'format_verified':False,'warning':'Heuristic inspection only. Candidate strings and container offsets are not verified map definitions or BIN addresses. No ROM, versions, map dimensions, axes or scaling are decoded. Unknown/compressed/encrypted formats may yield no candidates. No project data is executed or written.'}
