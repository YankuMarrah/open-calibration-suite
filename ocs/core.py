"""Bounded XDF reader and transactional binary editor. No dynamic expression execution."""
import ast
import hashlib
import math
import struct
import xml.etree.ElementTree as ET


def integer(v, default=0):
    if v is None or v == '': return default
    return int(v, 16 if str(v).lower().lstrip('-').startswith('0x') else 10)


def affine(source):
    """Return a,b for a*X+b, rejecting nonlinear/advanced expressions structurally."""
    def walk(n):
        if isinstance(n, ast.Constant) and type(n.value) in (int, float): return 0., float(n.value)
        if isinstance(n, ast.Name) and n.id.upper() == 'X': return 1., 0.
        if isinstance(n, ast.UnaryOp) and isinstance(n.op, (ast.UAdd, ast.USub)):
            a,b=walk(n.operand); s=-1 if isinstance(n.op,ast.USub) else 1; return a*s,b*s
        if isinstance(n, ast.BinOp):
            a,b=walk(n.left); c,d=walk(n.right)
            if isinstance(n.op, ast.Add): return a+c,b+d
            if isinstance(n.op, ast.Sub): return a-c,b-d
            if isinstance(n.op, ast.Mult) and not (a and c): return a*d+b*c,b*d
            if isinstance(n.op, ast.Div) and c == 0 and d != 0: return a/d,b/d
        raise ValueError('Unsupported/non-affine equation; raw-only editing')
    a,b=walk(ast.parse(source.strip() or 'X',mode='eval').body)
    if not all(map(math.isfinite,(a,b))) or a == 0: raise ValueError('Non-invertible equation; raw-only editing')
    return a,b


class Definition:
    def __init__(self, data):
        if len(data)>32*1024*1024 or b'<!DOCTYPE' in data.upper() or b'<!ENTITY' in data.upper(): raise ValueError('XDF too large or contains forbidden XML entities')
        root=ET.fromstring(data)
        if root.tag != 'XDFFORMAT': raise ValueError('Expected XDFFORMAT XML')
        self.sha256=hashlib.sha256(data).hexdigest(); self.items=[]; self.fields={}; self.warnings=[]
        header=root.find('XDFHEADER'); header=header if header is not None else ET.Element('XDFHEADER')
        base=header.find('BASEOFFSET'); self.base=integer(base.get('offset')) if base is not None else 0
        if base is not None and integer(base.get('subtract')): self.base=-self.base
        self.categories={integer(c.get('index'))+1:c.get('name','') for c in header.findall('CATEGORY')}
        self.title=header.findtext('deftitle','Untitled definition')
        defaults=header.find('DEFAULTS'); self.defaults=defaults.attrib if defaults is not None else {}
        self.blocked=any(x.tag in ('PAGE','XDFPAGE') for x in root.iter())
        if self.blocked: self.warnings.append('Page addressing is unsupported: all storage edits disabled')
        seen=set()
        for idx,node in enumerate(root):
            if node.tag == 'XDFHEADER': continue
            if node.tag not in ('XDFCONSTANT','XDFFLAG','XDFTABLE'):
                self.warnings.append('Unsupported '+node.tag+' retained in original XDF; not executed'); continue
            uid=node.get('uniqueid',str(idx)); canonical=str(integer(uid)); duplicate=canonical in seen; seen.add(canonical)
            item={'id':str(idx),'sourceId':uid,'title':node.findtext('title','Untitled'), 'description':node.findtext('description',''), 'kind':node.tag, 'categories':[self.categories.get(integer(c.get('category')),'Uncategorized') for c in node.findall('CATEGORYMEM')], 'fields':[], 'warnings':[]}
            if integer(node.get('flags')): item['warnings'].append('Presentation flags are not applied; showing storage order')
            if duplicate: item['warnings'].append('Duplicate uniqueid; edits disabled')
            known={'title','description','CATEGORYMEM','XDFAXIS','EMBEDDEDDATA','units','decimalpl','datatype','unittype','DALINK','MATH','mask','min','max','outputtype','rangelow','rangehigh'}
            for unknown in set(x.tag for x in node)-known:item['warnings'].append('Unsupported construct '+unknown)
            children=node.findall('XDFAXIS') if node.tag=='XDFTABLE' else [node]
            for child in children:
                key=str(idx)+':'+child.get('id','value'); em=child.find('EMBEDDEDDATA'); embed=child.find('embedinfo'); link=embed.get('linkobjid') if embed is not None else None
                if em is None or em.get('mmedaddress') is None:
                    labels=[x.get('value',x.text or '') for x in child.findall('LABEL')]
                    item['fields'].append({'key':key,'role':child.get('id','value'),'labels':labels,'error':'No embedded storage (labels/external axis only)', 'link':link, 'count':integer(child.findtext('indexcount'),1) }); continue
                try:
                    defaultflags=integer(self.defaults.get('signed')) | (integer(self.defaults.get('lsbfirst'))<<1) | (integer(self.defaults.get('float'))<<16)
                    flags=integer(em.get('mmedtypeflags'),defaultflags)
                    if flags & ~0x10007: raise ValueError('Unsupported storage flags')
                    bits=integer(em.get('mmedelementsizebits'),integer(self.defaults.get('datasizeinbits'),8))
                    if bits not in (8,16,32,64) or (bits==64 and not flags&0x10000): raise ValueError('Unsupported storage width')
                    if flags&0x10000 and bits not in (32,64): raise ValueError('Invalid float width')
                    rows=integer(em.get('mmedrowcount'),1); cols=integer(em.get('mmedcolcount'),1)
                    if rows<1 or cols<1 or rows*cols>65536: raise ValueError('Invalid dimensions')
                    mathnode=child.find('MATH'); eq=mathnode.get('equation','X') if mathnode is not None else 'X'
                    f={'key':key,'role':child.get('id','value'),'address':integer(em.get('mmedaddress'))+self.base,'bits':bits,'flags':flags,'rows':rows,'cols':cols,'major':integer(em.get('mmedmajorstridebits')),'minor':integer(em.get('mmedminorstridebits')),'equation':eq,'units':child.findtext('units',''),'mask':integer(node.findtext('mask')) if node.tag=='XDFFLAG' else 0,'rawOnly':False,'link':link,'disabled':self.blocked or duplicate}
                    if child.get('id') in ('x','y') and integer(child.findtext('indexcount'),rows*cols)!=rows*cols:raise ValueError('Axis count/storage mismatch')
                    if embed is not None and embed.get('type') not in ('0','1','3'):f.update(disabled=True,storageWarning='Unsupported axis embed type')
                    if f['mask'] and (f['mask']>2**bits-1 or flags&0x10001): raise ValueError('Unsupported signed/float mask')
                    if node.tag=='XDFFLAG' and not f['mask']: raise ValueError('Empty flag mask')
                    if len(child.findall('MATH'))>1 or (mathnode is not None and any(v.get('id','').upper()!='X' or v.attrib.keys()-{'id'} for v in mathnode.findall('VAR'))):
                        f.update(rawOnly=True,conversionError='Advanced math variables/per-cell equations unsupported')
                    try: f['scale'],f['bias']=affine(eq)
                    except (ValueError,SyntaxError,RecursionError) as e: f.update(rawOnly=True,conversionError=str(e),scale=1,bias=0)
                    if f['major']<0 or f['minor']<0 or f['major']%8 or f['minor']%8: raise ValueError('Packed/negative strides unsupported')
                    # Unknown storage attributes must never silently change addressing.
                    unknown=set(em.attrib)-{'mmedaddress','mmedelementsizebits','mmedtypeflags','mmedrowcount','mmedcolcount','mmedmajorstridebits','mmedminorstridebits'}
                    if unknown: f.update(disabled=True,storageWarning='Unsupported storage attributes: '+', '.join(sorted(unknown)))
                    self.fields[key]=f; item['fields'].append(f)
                except (ValueError,OverflowError) as e: item['fields'].append({'key':key,'role':child.get('id','value'),'error':str(e)})
            self.items.append(item)
        objects={str(integer(item['sourceId'])):item for item in self.items}
        for item in self.items:
            for position,f in enumerate(item['fields']):
                if not f.get('link'):continue
                target=objects.get(str(integer(f['link'])))
                linked=next((x for x in target['fields'] if x['role']=='z' and not x.get('error')),None) if target else None
                if linked is None:
                    item['warnings'].append('Linked axis unavailable: '+f['link']);continue
                if f.get('error'):
                    if linked['rows']*linked['cols']!=f['count']:
                        item['warnings'].append('Linked axis count mismatch: '+f['link']);continue
                    resolved=dict(linked,key=f['key'],role=f['role'],link=f['link'])
                    item['fields'][position]=resolved;self.fields[f['key']]=resolved
                elif any(f.get(k)!=linked.get(k) for k in ('address','bits','flags','scale','bias')):
                    item['warnings'].append('Embedded/linked axis conflict: showing embedded storage, not verified axis meaning')

    def summary(self): return {'title':self.title,'sha256':self.sha256,'items':self.items,'warnings':self.warnings}


def address(f, index):
    if type(index) is not int or not 0<=index<f['rows']*f['cols']: raise ValueError('Cell outside field')
    row,col=divmod(index,f['cols']); cm=f['flags']&4
    major=f['major'] or (f['rows'] if cm else f['cols'])*f['bits']; minor=f['minor'] or f['bits']
    return f['address']+((col*major+row*minor) if cm else (row*major+col*minor))//8


def codec(f):
    return ('<' if f['flags']&2 else '>')+({32:'f',64:'d'}[f['bits']] if f['flags']&0x10000 else {(8,False):'B',(8,True):'b',(16,False):'H',(16,True):'h',(32,False):'I',(32,True):'i'}[(f['bits'],bool(f['flags']&1))])


def raw(buffer,f,index):
    pos=address(f,index); size=f['bits']//8
    if pos<0 or pos+size>len(buffer): raise ValueError('Storage outside BIN')
    value=struct.unpack_from(codec(f),buffer,pos)[0]
    if not math.isfinite(value): raise ValueError('Non-finite stored float')
    return value


class Editor:
    def __init__(self, definition, binary, name='input.bin'):
        self.definition=definition; self.original=bytes(binary); self.working=bytearray(binary); self.name=name; self.undo_stack=[]; self.redo_stack=[]; self.dirty=set()

    def field(self,key): return self.definition.fields[key]

    def read(self,key):
        f=self.field(key); values=[]; originals=[]; raws=[]
        def convert(v): return int(v&f['mask']==f['mask']) if f['mask'] else v if f['rawOnly'] else v*f['scale']+f['bias']
        for i in range(f['rows']*f['cols']):
            v=raw(self.working,f,i); raws.append(v); values.append(convert(v)); originals.append(convert(raw(self.original,f,i)))
        return dict(f,values=values,originals=originals,raw=raws)

    def edit(self, changes):
        if not isinstance(changes,list) or not 0<len(changes)<=65536: raise ValueError('Invalid edit transaction')
        candidate=bytearray(self.working); actions=[]; touched=set()
        for change in changes:
            f=self.field(change['key']); i=change['index']; v=float(change['value']); mode=change.get('mode','converted')
            if f['disabled']: raise ValueError('Unsupported addressing; edits disabled')
            if not math.isfinite(v): raise ValueError('Finite value required')
            before=raw(candidate,f,i); pos=address(f,i); touched.update(range(pos,pos+f['bits']//8))
            if f['mask']:
                if v not in (0,1): raise ValueError('Flag requires 0 or 1')
                result=(before&~f['mask']) | (f['mask'] if v else 0)
            else:
                if f['rawOnly'] and mode!='raw': raise ValueError('Conversion unsupported; choose raw')
                exact=v if mode=='raw' else (v-f['bias'])/f['scale']
                if not math.isfinite(exact): raise ValueError('Conversion overflow')
                if not f['flags']&0x10000:
                    if mode=='raw' and not exact.is_integer(): raise ValueError('Integer raw value required')
                    result=math.floor(exact+.5) if exact>=0 else math.ceil(exact-.5)
                else: result=exact
            try: struct.pack_into(codec(f),candidate,pos,result)
            except (struct.error,OverflowError): raise ValueError('Value outside storage representation')
            raw(candidate,f,i)
            actions.append(dict(change,address=pos,stored=result))
        patch=[(i,self.working[i],candidate[i]) for i in sorted(touched) if self.working[i]!=candidate[i]]
        if patch: self.working=candidate; self.undo_stack.append((patch,actions)); self.redo_stack.clear(); self._update_dirty(patch)
        return self.receipt()

    def _update_dirty(self, patch):
        for i,_,_ in patch:
            if self.working[i]!=self.original[i]:self.dirty.add(i)
            else:self.dirty.discard(i)

    def undo(self):
        if self.undo_stack:
            p,a=self.undo_stack.pop()
            for i,v,_ in p:self.working[i]=v
            self.redo_stack.append((p,a));self._update_dirty(p)

    def redo(self):
        if self.redo_stack:
            p,a=self.redo_stack.pop()
            for i,_,v in p:self.working[i]=v
            self.undo_stack.append((p,a));self._update_dirty(p)

    def receipt(self):
        return {'format':'ocs-edit-receipt-1','original_sha256':hashlib.sha256(self.original).hexdigest(),'edited_sha256':hashlib.sha256(self.working).hexdigest(),'xdf_sha256':self.definition.sha256,'checksum_recalculated':False,'original_preserved':True,'changes':[{'address':i,'before':self.original[i],'after':self.working[i]} for i in sorted(self.dirty)],'actions':[a for _,group in self.undo_stack for a in group]}
