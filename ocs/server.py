"""Loopback-only, token-protected, memory-only HTTP application."""
import argparse
import errno
import base64
import json
import secrets
import threading
import xml.etree.ElementTree as ET
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from .core import Definition, Editor
from . import __version__

WEB=Path(__file__).resolve().parent.parent/'web'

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
            files={'/':('index.html','text/html'),'/app.js':('app.js','text/javascript'),'/style.css':('style.css','text/css'),'/checksum.js':('checksum.js','text/javascript'),'/graph.js':('graph.js','text/javascript'),'/appearance.js':('appearance.js','text/javascript'),'/file-workflow.js':('file-workflow.js','text/javascript')}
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
                    if self.path=='/api/open':
                        definition=Definition(base64.b64decode(data['xdf'],validate=True)); binary=base64.b64decode(data['bin'],validate=True)
                        if not 0<len(binary)<=16*1024*1024:raise ValueError('BIN size must be 1 byte to 16 MiB')
                        editor=Editor(definition,binary,Path(data.get('name','input.bin')).name)
                        self.server.editor=editor; result=definition.summary()
                    else:
                        e=self.server.editor
                        if e is None:raise ValueError('Open XDF and BIN first')
                        if self.path=='/api/read':result=e.read(data['key'])
                        elif self.path=='/api/edit':result=e.edit(data['changes'])
                        elif self.path=='/api/undo':e.undo();result=e.receipt()
                        elif self.path=='/api/redo':e.redo();result=e.receipt()
                        elif self.path=='/api/receipt':result=e.receipt()
                        elif self.path=='/api/save':result={'name':Path(e.name).stem+'-edited.bin','bin':base64.b64encode(e.working).decode(),'receipt':e.receipt()}
                        else:raise ValueError('Unknown endpoint')
                self.send(result)
            except (ValueError,KeyError,TypeError,OverflowError,RecursionError, ET.ParseError) as error:self.send({'error':str(error)},400)
    server=ThreadingHTTPServer(('127.0.0.1',port),Handler); server.editor=None; server.lock=threading.RLock()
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
