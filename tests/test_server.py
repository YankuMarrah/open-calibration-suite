import base64,json,threading,unittest,urllib.request,urllib.error,re
from ocs.server import make_server, make_available_server
from test_core import ROOT

class ServerTests(unittest.TestCase):
    def setUp(self):
        self.server=make_server(0);self.thread=threading.Thread(target=self.server.serve_forever,daemon=True);self.thread.start();self.url=f'http://127.0.0.1:{self.server.server_port}'
        with urllib.request.urlopen(self.url) as r:
            self.html=r.read().decode();self.assertIn("frame-ancestors 'none'",r.headers['Content-Security-Policy'])
        self.token=re.search('name="ocs-token" content="([^"]+)"',self.html)[1]
    def tearDown(self):self.server.shutdown();self.server.server_close()
    def post(self,path,data,token=None):
        req=urllib.request.Request(self.url+'/api/'+path,json.dumps(data).encode(),headers={'X-OCS-Token':self.token if token is None else token,'Content-Type':'application/json'})
        with urllib.request.urlopen(req) as r:return json.load(r)
    def test_launch_avoids_occupied_port(self):
        second=make_available_server(self.server.server_port)
        try:self.assertNotEqual(second.server_port,self.server.server_port)
        finally:second.server_close()

    def test_current_assets_and_version(self):
        with urllib.request.urlopen(self.url+'/api/info') as r:
            info=json.load(r);self.assertEqual(info['version'],'0.10.9');self.assertTrue(info['ready'])
        for name in ['map-list.js','checksum-manager.js','checksum-manager.css','checksum-audit.js','context-menu.js','classic.css','surface.js','classic.js','file-workflow.js','appearance.js','app.js','graph.js','window-manager.js','table-tools.js','table-toolbox.js']:
            with urllib.request.urlopen(self.url+'/'+name) as r:self.assertEqual(r.status,200)
        self.assertIn('id="workspace-files"',self.html)
        self.assertIn('id="load-error"',self.html)

    def test_loopback_start_without_dns(self):
        from unittest.mock import patch
        with patch('socket.getfqdn', side_effect=AssertionError('Unexpected DNS lookup')):
            with make_server(0) as server:
                self.assertEqual(server.server_name, '127.0.0.1')
                self.assertEqual(server.server_port, server.socket.getsockname()[1])

    def test_map_list_preserves_dirty_session_and_preview(self):
        payload={'file':base64.b64encode((ROOT/'examples/map-list.csv').read_bytes()).decode(),'format':'csv'}
        with self.assertRaises(urllib.error.HTTPError):
            self.post('map-list',payload)
        files={k:base64.b64encode((ROOT/'examples'/('demo.'+k)).read_bytes()).decode() for k in ('xdf','bin')}
        session=self.post('open',files)
        key=next(f['key'] for f in session['items'][0]['fields'] if f['role']=='z')
        value=self.post('read',{'key':key})['values'][0]
        change={'key':key,'index':0,'mode':'converted','value':value+1}
        self.post('edit',{'changes':[change]})
        before=self.post('save',{})
        preview=self.post('preview',{'changes':[dict(change,value=value+2)]})
        result=self.post('map-list',payload)
        self.assertEqual(result['entries'][0]['id'],session['items'][0]['id'])
        for bad in [dict(payload,path='somewhere'),dict(payload,file='!!!!')]:
            with self.assertRaises(urllib.error.HTTPError):
                self.post('map-list',bad)
        self.assertEqual(self.post('save',{})['bin'],before['bin'])
        self.post('apply-preview',{'token':preview['token']})
        self.post('undo',{})
        self.assertEqual(self.post('save',{})['bin'],before['bin'])

    def test_surface_group_transaction(self):
        files={k:base64.b64encode((ROOT/'examples'/('demo.'+k)).read_bytes()).decode() for k in ('xdf','bin')}
        surface=next(item for item in self.post('open',files)['items'] if item['title']=='Demo surface')
        key=next(f['key'] for f in surface['fields'] if f['role']=='z')
        def binary():
            return base64.b64decode(self.post('save',{})['bin'])
        before=binary()
        values=self.post('read',{'key':key})['values']
        indices=[0,2,5,7]
        changes=[{'key':key,'index':i,'value':values[i]+1.5,'mode':'converted'} for i in indices]
        with self.assertRaises(urllib.error.HTTPError):
            self.post('edit',{'changes':changes[:-1]+[dict(changes[-1],value=999999)]})
        self.assertEqual(binary(),before)
        self.post('edit',{'changes':changes})
        after=binary()
        self.assertEqual([i for i,(a,b) in enumerate(zip(before,after)) if a!=b],[16+2*i for i in indices])
        self.assertEqual(self.post('read',{'key':key})['values'],[v+1.5 if i in indices else v for i,v in enumerate(values)])
        self.post('undo',{})
        self.assertEqual(binary(),before)
        self.post('redo',{})
        self.assertEqual(binary(),after)

    def test_preview_apply_undo_and_stale_refusal(self):
        files={k:base64.b64encode((ROOT/'examples'/('demo.'+ext)).read_bytes()).decode() for k,ext in [('xdf','xdf'),('bin','bin')]}
        definition=self.post('open',files);key=definition['items'][1]['fields'][0]['key']
        original=self.post('save',{})['bin']
        changes=[{'key':key,'index':0,'value':2.1},{'key':key,'index':1,'value':3}]
        preview=self.post('preview',{'changes':changes})
        self.assertTrue(preview['working_unchanged']);self.assertEqual(preview['cells'][0]['stored'],2)
        self.assertEqual(self.post('save',{})['bin'],original)
        self.post('apply-preview',{'token':preview['token']});self.assertEqual(self.post('read',{'key':key})['values'][:2],[2,3])
        self.post('undo',{});self.assertEqual(self.post('save',{})['bin'],original)
        with self.assertRaises(urllib.error.HTTPError):self.post('apply-preview',{'token':preview['token']})
        preview=self.post('preview',{'changes':changes})
        self.post('edit',{'changes':[{'key':key,'index':3,'value':5}]})
        current=self.post('save',{})['bin']
        with self.assertRaises(urllib.error.HTTPError):self.post('apply-preview',{'token':preview['token']})
        self.assertEqual(self.post('save',{})['bin'],current)
        with self.assertRaises(urllib.error.HTTPError):self.post('preview',{'changes':[{'key':key,'index':0,'value':999999}]})
        self.assertEqual(self.post('save',{})['bin'],current)
        self.post('open',files)
        with self.assertRaises(urllib.error.HTTPError):self.post('apply-preview',{'token':preview['token']})

    def test_compare_diff_hex_and_close(self):
        files={k:base64.b64encode((ROOT/'examples'/('demo.'+ext)).read_bytes()).decode() for k,ext in [('xdf','xdf'),('bin','bin')]}
        definition=self.post('open',files);key=definition['items'][1]['fields'][0]['key']
        comparison=bytearray((ROOT/'examples/demo.bin').read_bytes());comparison[48]=12
        self.post('compare',{'bin':base64.b64encode(comparison).decode(),'name':'other.bin'})
        self.assertEqual(self.post('read',{'key':key})['comparison']['values'][0],3)
        diff=self.post('diff',{});self.assertEqual(diff['total'],1);self.assertEqual(diff['baseline'],'other.bin')
        self.assertEqual(self.post('receipt',{})['changes'],[])
        view=self.post('hex',{'address':'0x30','count':16});self.assertEqual(view['working'][0],4)
        with self.assertRaises(urllib.error.HTTPError):self.post('compare',{'bin':'AA=='})
        self.post('clear-compare',{});self.assertEqual(self.post('diff',{})['total'],0)
        self.post('close',{})
        with self.assertRaises(urllib.error.HTTPError):self.post('read',{'key':key})

    def test_multiple_comparison_slots_preserve_working_history(self):
        files={k:base64.b64encode((ROOT/'examples'/('demo.'+ext)).read_bytes()).decode() for k,ext in [('xdf','xdf'),('bin','bin')]}
        definition=self.post('open',files);key=definition['items'][1]['fields'][0]['key']
        self.post('edit',{'changes':[{'key':key,'index':0,'value':5}]})
        saved=self.post('save',{})['bin'];receipt=self.post('receipt',{})
        for slot in range(1,5):
            b=bytearray((ROOT/'examples/demo.bin').read_bytes());b[48]=slot*8
            self.post('compare',{'slot':slot,'bin':base64.b64encode(b).decode(),'name':str(slot)+'.bin'})
        info=self.post('comparisons',{});self.assertEqual(info['active'],4);self.assertEqual(len(info['slots']),4)
        self.assertNotIn('comparisons',self.post('read',{'key':key}))
        overlays=self.post('read',{'key':key,'overlays':True})['comparisons']
        self.assertEqual([c['slot'] for c in overlays],[1,2,3,4])
        self.assertEqual([c['values'][0] for c in overlays],[2,4,6,8])
        self.assertEqual([c['raw'][0] for c in overlays],[8,16,24,32])
        self.assertEqual(self.post('comparisons',{}),info)
        for slot in range(1,5):
            self.post('select-compare',{'slot':slot});f=self.post('read',{'key':key})
            self.assertEqual(f['comparison']['values'][0],slot*2);self.assertEqual(f['comparison']['slot'],slot)
            self.assertEqual(self.post('diff',{})['baseline'],str(slot)+'.bin')
        for bad in [0,5,True,'2']:
            with self.assertRaises(urllib.error.HTTPError):self.post('compare',{'slot':bad,'bin':files['bin']})
        with self.assertRaises(urllib.error.HTTPError):self.post('compare',{'slot':1,'bin':'AA=='})
        self.assertEqual(self.post('comparisons',{}),dict(active=4,slots=info['slots']))
        self.assertEqual(self.post('save',{})['bin'],saved);self.assertEqual(self.post('receipt',{}),receipt)
        self.post('clear-compare',{'slot':2});self.assertEqual(self.post('comparisons',{})['active'],4)
        self.post('clear-compare',{});self.assertEqual(self.post('comparisons',{})['active'],1)
        with self.assertRaises(urllib.error.HTTPError):self.post('select-compare',{'slot':2})
        self.post('undo',{});self.assertEqual(self.post('save',{})['bin'],files['bin'])
        self.post('redo',{});self.assertEqual(self.post('save',{})['bin'],saved)
        self.post('open',files);self.assertEqual(self.post('comparisons',{}),dict(active=None,slots=[]));self.assertEqual(self.post('read',{'key':key,'overlays':True})['comparisons'],[])

    def test_difference_paging_ranges_and_readonly(self):
        binary=bytes(4096);encoded=base64.b64encode(binary).decode()
        self.post('open',{'xdf':base64.b64encode((ROOT/'examples/demo.xdf').read_bytes()).decode(),'bin':encoded})
        comparison=bytes([1])*4096
        self.post('compare',{'slot':3,'bin':base64.b64encode(comparison).decode(),'name':'many.bin'})
        found=[];offset=0
        while True:
            page=self.post('diff',{'limit':700,'offset':offset})
            self.assertEqual(page['total'],4096);found.extend(r['address'] for r in page['rows'])
            if page['next_offset'] is None:break
            offset=page['next_offset']
        self.assertEqual(found,list(range(4096)))
        page=self.post('diff',{'start':'0x100','end':'0x200','offset':250,'limit':100})
        self.assertEqual(page['total'],256);self.assertEqual([r['address'] for r in page['rows']],list(range(506,512)));self.assertIsNone(page['next_offset'])
        self.assertEqual(self.post('diff',{'start':'0x1000','end':'0x1000'})['rows'],[])
        self.assertEqual(self.post('diff',{'offset':4096})['rows'],[])
        for args in [{'start':-1},{'end':4097},{'start':3,'end':2},{'offset':-1},{'offset':True},{'offset':'1'},{'limit':0},{'limit':2001},{'limit':True}]:
            with self.assertRaises(urllib.error.HTTPError):self.post('diff',args)
        self.assertEqual(self.post('save',{})['bin'],encoded);self.assertEqual(self.post('receipt',{})['changes'],[])
        self.post('clear-compare',{});self.assertEqual(self.post('diff',{})['total'],0)

    def test_ols_inspection_is_readonly_and_not_import(self):
        sample=(7).to_bytes(4,'little')+b'KFMIRL_\x00'+b'unsupported payload'
        result=self.post('inspect-ols',{'project':base64.b64encode(sample).decode()})
        self.assertFalse(result['editable_import']);self.assertFalse(result['format_verified'])
        self.assertEqual(result['candidate_symbols'],[dict(symbol='KFMIRL_',container_offset=4)])
        unknown=self.post('inspect-ols',{'project':base64.b64encode(b'unknown').decode()});self.assertEqual(unknown['candidate_count'],0)
        with self.assertRaises(urllib.error.HTTPError):self.post('inspect-ols',{'project':''})
        files={k:base64.b64encode((ROOT/'examples'/('demo.'+ext)).read_bytes()).decode() for k,ext in [('xdf','xdf'),('bin','bin')]}
        d=self.post('open',files);key=d['items'][1]['fields'][0]['key'];self.post('edit',{'changes':[dict(key=key,index=0,value=3)]})
        before=self.post('save',{});self.post('inspect-ols',{'project':base64.b64encode(sample).decode()});self.assertEqual(self.post('save',{}),before)
        self.post('undo',{});self.assertEqual(self.post('save',{})['bin'],files['bin'])

    def test_http_save_reopen_and_reject(self):
        with self.assertRaises(urllib.error.HTTPError):self.post('receipt',{},token='wrong')
        with self.assertRaises(urllib.error.HTTPError):self.post('open',{'xdf':base64.b64encode(b'<invalid').decode(),'bin':'AA=='})
        files={k:base64.b64encode((ROOT/'examples'/('demo.'+ext)).read_bytes()).decode() for k,ext in [('xdf','xdf'),('bin','bin')]};files['name']='demo.bin';d=self.post('open',files);key=d['items'][1]['fields'][0]['key']
        self.post('edit',{'changes':[{'key':key,'index':0,'value':3}]});saved=self.post('save',{});self.assertEqual(saved['name'],'demo-edited.bin');self.assertEqual(base64.b64decode(saved['bin'])[48],12)
        self.post('undo',{});self.assertEqual(self.post('receipt',{})['changes'],[]);self.post('redo',{});self.assertEqual(self.post('save',{})['bin'],saved['bin'])
        files['bin']=saved['bin'];self.post('open',files);self.assertEqual(self.post('read',{'key':key})['values'][0],3)

if __name__=='__main__':unittest.main()
