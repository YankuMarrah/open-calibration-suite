"""Loopback-only, token-protected, memory-only HTTP application."""
import argparse
import errno
import hashlib
import base64
import json
import secrets
import socket
import threading
import xml.etree.ElementTree as ET
import webbrowser
from socketserver import TCPServer
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from .core import Definition, Editor
from . import __version__
from .map_list import review as review_map_list
from .ols_inspect import inspect_ols
from .project import load_latest, match_checksum_profile

WEB=Path(__file__).resolve().parent.parent/'web'

class LocalHTTPServer(ThreadingHTTPServer):
    # Windows SO_REUSEADDR permits a second listener on an occupied port.
    # Exclusive binding keeps launcher fallback reliable and sessions isolated.
    allow_reuse_address = not hasattr(socket, 'SO_EXCLUSIVEADDRUSE')

    def server_bind(self):
        if hasattr(socket, 'SO_EXCLUSIVEADDRUSE'):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        # HTTPServer would reverse-resolve the loopback address before
        # listening. Keep startup independent of the local DNS resolver.
        TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address


def make_server(port=8765):
    token=secrets.token_urlsafe(32)
    class Handler(BaseHTTPRequestHandler):
        def log_message(self,*args): pass
        def send(self,data,status=200,kind='application/json'):
            if kind=='application/json': data=json.dumps(data,allow_nan=False).encode()
            self.send_response(status); self.send_header('Content-Type',kind); self.send_header('Content-Length',str(len(data)))
            self.send_header('Cache-Control','no-store'); self.send_header('X-Content-Type-Options','nosniff'); self.send_header('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self' data:; object-src 'none'; frame-ancestors 'none'")
            self.end_headers(); self.wfile.write(data)
        def valid_host(self): return self.headers.get('Host')==f'127.0.0.1:{self.server.server_port}'
        def do_GET(self):
            if not self.valid_host(): return self.send({'error':'Invalid host'},403)
            if self.path=='/api/info':return self.send({'version':__version__,'editor':'local','ready':True})
            files={'/map-list.js':('map-list.js','text/javascript'),'/checksum-manager.js':('checksum-manager.js','text/javascript'),'/checksum-audit.js':('checksum-audit.js','text/javascript'),'/checksum-manager.css':('checksum-manager.css','text/css'),'/context-menu.js':('context-menu.js','text/javascript'),'/classic.css':('classic.css','text/css'),'/classic.js':('classic.js','text/javascript'),'/surface.js':('surface.js','text/javascript'),'/latest-project.js':('latest-project.js','text/javascript'),'/storage-views.js':('storage-views.js','text/javascript'),'/workspace-layout.js':('workspace-layout.js','text/javascript'),'/':('index.html','text/html'),'/app.js':('app.js','text/javascript'),'/style.css':('style.css','text/css'),'/checksum.js':('checksum.js','text/javascript'),'/graph.js':('graph.js','text/javascript'),'/appearance.js':('appearance.js','text/javascript'),'/file-workflow.js':('file-workflow.js','text/javascript'),'/window-manager.js':('window-manager.js','text/javascript'),'/table-tools.js':('table-tools.js','text/javascript'),'/table-toolbox.js':('table-toolbox.js','text/javascript')}
            if self.path not in files:return self.send({'error':'Not found'},404)
            name,kind=files[self.path]; data=(WEB/name).read_bytes()
            if name=='index.html':data=data.replace(b'__TOKEN__',token.encode())
            self.send(data,kind=kind)
        def do_POST(self):
            if not self.valid_host() or self.headers.get('X-OCS-Token')!=token:return self.send({'error':'Unauthorized'},403)
            origin=self.headers.get('Origin')
            if origin and origin!=f'http://127.0.0.1:{self.server.server_port}':return self.send({'error':'Invalid origin'},403)
            try:
                size=int(self.headers.get('Content-Length','0'))
                if not 0<size<=48*1024*1024: raise ValueError('Request too large')
                data=json.loads(self.rfile.read(size))
                with self.server.lock:
                    if self.path=='/api/latest-project':
                        if origin!=f'http://127.0.0.1:{self.server.server_port}':
                            return self.send({'error':'Invalid origin'},403)
                        if data!={}:raise ValueError('Project paths cannot be supplied by the browser')
                        result=load_latest()
                    elif self.path=='/api/inspect-ols':
                        result=inspect_ols(base64.b64decode(data['project'],validate=True))
                    elif self.path=='/api/close':
                        self.server.editor=None;self.server.comparison=None;self.server.comparisons={};self.server.active_comparison=None;self.server.preview=None;result={'closed':True}
                    elif self.path=='/api/open':
                        definition=Definition(base64.b64decode(data['xdf'],validate=True)); binary=base64.b64decode(data['bin'],validate=True)
                        if not 0<len(binary)<=16*1024*1024:raise ValueError('BIN size must be 1 byte to 16 MiB')
                        editor=Editor(definition,binary,Path(data.get('name','input.bin')).name)
                        self.server.editor=editor;self.server.comparison=None;self.server.comparisons={};self.server.active_comparison=None;self.server.preview=None;result=definition.summary()
                    else:
                        e=self.server.editor
                        if e is None:raise ValueError('Open XDF and BIN first')
                        if self.path=='/api/map-list':
                            if set(data) != {'file', 'format'} or not isinstance(data['file'], str) or len(data['file']) > 2796204:
                                raise ValueError('Expected a map list up to 2 MiB and its format')
                            result=review_map_list(base64.b64decode(data['file'],validate=True),
                                                   data['format'],e.definition,len(e.original))
                        elif self.path=='/api/checksum-profile':
                            if origin!=f'http://127.0.0.1:{self.server.server_port}':
                                return self.send({'error':'Invalid origin'},403)
                            if data!={}:raise ValueError('Profile matching accepts no paths or overrides')
                            result={'match':match_checksum_profile(e.original,e.definition.sha256)}
                        elif self.path=='/api/read':
                            result=e.read(data['key'])
                            if data.get('overlays') is True:
                                result['comparisons']=[dict(slot=slot,name=c.name,values=field['values'],raw=field['raw']) for slot,c in sorted(self.server.comparisons.items()) for field in [c.read(data['key'])]]
                            if self.server.comparison is not None:
                                compare=self.server.comparison.read(data['key']);result['comparison']={'values':compare['values'],'raw':compare['raw'],'name':self.server.comparison.name,'slot':self.server.active_comparison}
                        elif self.path=='/api/compare':
                            binary=base64.b64decode(data['bin'],validate=True)
                            if len(binary)!=len(e.original):raise ValueError('Comparison BIN must have the same length as the working BIN')
                            slot=data.get('slot',1)
                            if type(slot) is not int or slot not in range(1,5):raise ValueError('Comparison slot must be 1 through 4')
                            candidate=Editor(e.definition,binary,Path(data.get('name','comparison.bin')).name)
                            self.server.comparisons[slot]=candidate;self.server.active_comparison=slot;self.server.comparison=candidate
                            result={'name':candidate.name,'size':len(binary),'slot':slot}
                        elif self.path=='/api/comparisons':
                            result={'active':self.server.active_comparison,'slots':[{'slot':slot,'name':c.name,'size':len(c.original)} for slot,c in sorted(self.server.comparisons.items())]}
                        elif self.path=='/api/select-compare':
                            slot=data.get('slot')
                            if type(slot) is not int or slot not in self.server.comparisons:raise ValueError('Load this comparison slot first')
                            self.server.active_comparison=slot;self.server.comparison=self.server.comparisons[slot];result={'active':slot}
                        elif self.path=='/api/clear-compare':
                            slot=data.get('slot',self.server.active_comparison)
                            if slot is not None and (type(slot) is not int or slot not in range(1,5)):raise ValueError('Comparison slot must be 1 through 4')
                            self.server.comparisons.pop(slot,None)
                            if slot==self.server.active_comparison:
                                self.server.active_comparison=next(iter(sorted(self.server.comparisons)),None)
                                self.server.comparison=self.server.comparisons.get(self.server.active_comparison)
                            result={'cleared':True,'active':self.server.active_comparison}
                        elif self.path=='/api/diff':
                            comparison=self.server.comparison;baseline=comparison.original if comparison is not None else e.original
                            start=int(str(data.get('start','0')),0);end=int(str(data.get('end',len(baseline))),0)
                            offset=data.get('offset',0);limit=data.get('limit',2000)
                            if not 0<=start<=end<=len(baseline):raise ValueError('Invalid difference address range')
                            if type(offset) is not int or offset<0 or offset>len(baseline):raise ValueError('Invalid difference page offset')
                            if type(limit) is not int or not 1<=limit<=2000:raise ValueError('Difference page size must be 1 through 2000')
                            rows=[];total=0
                            for i in range(start,end):
                                a=baseline[i];b=e.working[i]
                                if a!=b:
                                    if offset<=total<offset+limit:rows.append({'address':i,'baseline':a,'working':b})
                                    total+=1
                            result={'baseline':comparison.name if comparison is not None else 'Opened original','total':total,'rows':rows,'truncated':total>offset+len(rows),'offset':offset,'limit':limit,'start':start,'end':end,'next_offset':offset+len(rows) if offset+len(rows)<total else None}
                        elif self.path=='/api/hex':
                            start=int(str(data.get('address',0)),0);count=min(1024,max(16,int(data.get('count',256))))
                            if start<0 or start>=len(e.working):raise ValueError('Address outside BIN')
                            end=min(len(e.working),start+count)
                            result={'address':start,'original':list(e.original[start:end]),'working':list(e.working[start:end]),'size':len(e.working)}
                        elif self.path=='/api/preview':
                            changes=data['changes'];candidate=Editor(e.definition,e.working);candidate.edit(changes)
                            keys={change['key'] for change in changes}
                            before={key:e.read(key) for key in keys};after={key:candidate.read(key) for key in keys}
                            preview_token=secrets.token_urlsafe(24)
                            self.server.preview={'token':preview_token,'baseline':hashlib.sha256(e.working).hexdigest(),'changes':changes}
                            cells=[]
                            for change in changes[:200]:
                                key=change['key'];index=change['index'];mode=change.get('mode','converted');source=before[key];target=after[key]
                                raw_mode=mode=='raw' and not source['mask'];vector='raw' if raw_mode else 'values'
                                cells.append({'key':key,'index':index,'before':source[vector][index],'requested':change['value'],'stored':target[vector][index]})
                            result={'token':preview_token,'cells':cells,'cell_count':len(changes),'changed_bytes':len(candidate.dirty),'truncated':len(changes)>len(cells),'working_unchanged':True}
                        elif self.path=='/api/apply-preview':
                            preview=self.server.preview
                            if preview is None or not secrets.compare_digest(str(data.get('token','')),preview['token']):raise ValueError('Preview expired. Create another preview.')
                            if hashlib.sha256(e.working).hexdigest()!=preview['baseline']:raise ValueError('Workspace changed after this preview. Preview again before applying.')
                            result=e.edit(preview['changes']);self.server.preview=None
                        elif self.path=='/api/edit':result=e.edit(data['changes'])
                        elif self.path=='/api/undo':e.undo();result=e.receipt()
                        elif self.path=='/api/redo':e.redo();result=e.receipt()
                        elif self.path=='/api/receipt':result=e.receipt()
                        elif self.path=='/api/save':result={'name':Path(e.name).stem+'-edited.bin','bin':base64.b64encode(e.working).decode(),'receipt':e.receipt()}
                        else:raise ValueError('Unknown endpoint')
                self.send(result)
            except (ValueError,KeyError,TypeError,OverflowError,RecursionError, ET.ParseError) as error:self.send({'error':str(error)},400)
    server=LocalHTTPServer(('127.0.0.1',port),Handler); server.editor=None; server.comparison=None;server.comparisons={};server.active_comparison=None; server.preview=None; server.lock=threading.RLock()
    return server

def make_available_server(port, attempts=20):
    for candidate in range(port, port + attempts):
        try:
            return make_server(candidate)
        except OSError as error:
            if error.errno != errno.EADDRINUSE: raise
    raise OSError('No free local port found. Close an older app server and try again.')

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--port',type=int,default=8765);parser.add_argument('--no-browser',action='store_true');parser.add_argument('--desktop',action='store_true');args=parser.parse_args()
    server=make_available_server(args.port)
    url=f'http://127.0.0.1:{server.server_port}'
    print('Open Calibration Suite:',url,flush=True)
    if args.desktop:
        try:import webview
        except ImportError:raise SystemExit('Optional desktop shell requires: pip install pywebview')
        threading.Thread(target=server.serve_forever,daemon=True).start();webview.create_window('Open Calibration Suite',url,width=1440,height=950);webview.start();server.shutdown()
    else:
        if not args.no_browser:webbrowser.open(url)
        try:server.serve_forever()
        except KeyboardInterrupt:pass
    server.server_close()

if __name__=='__main__':main()
