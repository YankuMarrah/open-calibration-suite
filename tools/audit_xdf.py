import argparse,collections,json,xml.etree.ElementTree as ET
from pathlib import Path

def main():
    p=argparse.ArgumentParser();p.add_argument('xdf');p.add_argument('--compatibility-output');args=p.parse_args();source=Path(args.xdf);data=source.read_bytes()
    if b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper():raise ValueError('Entities forbidden')
    root=ET.fromstring(data);integer=lambda x:int(x,16 if x.lower().startswith('0x') else 10)
    ids=[integer(x.get('uniqueid')) for x in root if x.get('uniqueid')];header=root.find('XDFHEADER');categories={integer(x.get('index'))+1 for x in header.findall('CATEGORY')}
    report={'bytes':len(data),'well_formed':True,'version':root.get('version'),'top_level_counts':dict(collections.Counter(x.tag for x in root)),'duplicate_ids':[hex(k) for k,v in collections.Counter(ids).items() if v>1],'unresolved_category_references':sorted({integer(x.get('category')) for x in root.iter('CATEGORYMEM')}-categories),'storage_flags':dict(collections.Counter(x.get('mmedtypeflags','default') for x in root.iter('EMBEDDEDDATA'))),'equations':len(list(root.iter('MATH'))),'native_tunerpro_tested':False}
    if args.compatibility_output:
        output=Path(args.compatibility_output)
        if output.resolve()==source.resolve() or output.exists():raise ValueError('Candidate output must be a new, separately named file')
        for category in header.findall('CATEGORY'):category.set('index',hex(integer(category.get('index'))))
        for description in root.iter('description'):description.text=(description.text or '').encode('ascii','replace').decode()[:512]
        ET.indent(root);ET.ElementTree(root).write(output,encoding='utf-8',xml_declaration=True);report['candidate_created']=True
    print(json.dumps(report,indent=2))
if __name__=='__main__':main()
