"""Local-only validation. Accept paths explicitly; never copy inputs into repository."""
import argparse
import hashlib
import json
import time
from pathlib import Path
from ocs.core import Definition,Editor,raw,address

def main():
    p=argparse.ArgumentParser();p.add_argument('xdf');p.add_argument('bin');p.add_argument('--report');args=p.parse_args()
    source=Path(args.bin);binary=source.read_bytes();original_hash=hashlib.sha256(binary).hexdigest();t=time.perf_counter();definition=Definition(Path(args.xdf).read_bytes());parse_ms=(time.perf_counter()-t)*1000
    editor=Editor(definition,binary);cells=0;readable=0;edited=0;errors=[];rawonly=0
    for key,f in definition.fields.items():
        try:field=editor.read(key)
        except ValueError as e:errors.append({'field':key,'reason':str(e)});continue
        readable+=1;rawonly+=f['rawOnly'];changes=[]
        for i,v in enumerate(field['values']):
            changes.append(dict(key=key,index=i,value=field['raw'][i] if f['rawOnly'] else v,mode='raw' if f['rawOnly'] else 'converted'))
        editor.edit(changes);cells+=len(changes)
        if editor.working!=binary:raise AssertionError('Roundtrip changed bytes '+key)
        if f['disabled']:continue
        v=field['values'][0] if f['mask'] else field['raw'][0]
        for proposed in ([1-v] if f['mask'] else [v+1,v-1]):
            try:editor.edit([dict(key=key,index=0,value=proposed,mode='raw')])
            except ValueError:continue
            if not editor.dirty:continue
            permitted=set(range(address(f,0),address(f,0)+f['bits']//8))
            if editor.dirty-permitted:raise AssertionError('Unexpected changed byte')
            reopened=Editor(definition,editor.working)
            if reopened.read(key)['raw']!=editor.read(key)['raw']:raise AssertionError('Reopen mismatch')
            editor.undo()
            if editor.working!=binary:raise AssertionError('Undo mismatch')
            editor.redo();editor.undo();edited+=1;break
    if hashlib.sha256(source.read_bytes()).hexdigest()!=original_hash:raise AssertionError('Original changed')
    result={'status':'PASS','definitions':len(definition.items),'fields':len(definition.fields),'readable_fields':readable,'cells_roundtripped':cells,'fields_edited_saved_reopened_undone_redone':edited,'raw_only_fields':rawonly,'unreadable_fields':errors,'parse_ms':round(parse_ms,2),'total_seconds':round(time.perf_counter()-t,2),'original_preserved':True,'scope':'Local parser/storage tests; no firmware semantics or hardware certification'}
    if args.report:Path(args.report).write_text(json.dumps(result,indent=2))
    print(json.dumps(result,indent=2))
if __name__=='__main__':main()
