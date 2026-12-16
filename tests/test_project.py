"""Synthetic project only. No user settings or private paths required."""
import base64
import hashlib
import json
from pathlib import Path
import re
import tempfile
import threading
import unittest
from unittest.mock import patch
from urllib.error import HTTPError
from urllib.request import Request, urlopen

from ocs import project
from ocs.server import make_server


def digest(data):
    return hashlib.sha256(data).hexdigest()


class ProjectTests(unittest.TestCase):
    def setUp(self):
        td = tempfile.TemporaryDirectory()
        self.addCleanup(td.cleanup)
        self.root = Path(td.name)
        self.config = self.root / 'registration.json'
        self.pointer = self.root / 'outputs/OCS-SW0003/current.json'
        self.pointer.parent.mkdir(parents=True)
        self.xdf = (project.APP / 'examples/demo.xdf').read_bytes()
        self.binary = (project.APP / 'examples/demo.bin').read_bytes()
        self.guard = b'inert test guard'
        self.config.write_text(json.dumps(dict(format=1, root='.', target_sha256=digest(self.binary),
            profile_core_sha256=project.profile_digest(dict(base_sha256=digest(self.binary),size=len(self.binary))),
            guard_sha256=digest(self.guard), engine_sha256=digest((project.APP/'web/checksum.js').read_bytes()))))
        hook = patch('ocs.project.config_path',return_value=self.config)
        hook.start()
        self.addCleanup(hook.stop)
        self.publish(1)

    def publish(self, revision):
        definition = project.Definition(self.xdf)
        policy = dict(target_sha256=digest(self.binary),xdf_sha256=digest(self.xdf),fields=[dict(id='0x1',role='z')])
        profile = dict(base_sha256=digest(self.binary),size=len(self.binary))
        release, work = f'outputs/ME75-v{revision}', f'work/v{revision}'
        files = dict(xdf=(release+'/demo.xdf',self.xdf),bin=('work/v11/target.bin',self.binary),
            policy=(release+f'/edit-policy-v{revision}.json',json.dumps(policy).encode()),
            profile=(work+'/checksum-profile.json',json.dumps(profile).encode()),
            guard=(work+'/checksum-mask-guard.js',self.guard))
        hashes = {}
        for name,(relative,content) in files.items():
            path = self.root / relative
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_bytes(content)
            hashes[name] = digest(content)
        self.manifest = dict(revision=revision,definitions=len(definition.items),fields=len(definition.fields),
                             names=dict(xdf='demo.xdf',bin='demo.bin'),sha256=hashes)
        self.pointer.write_text(json.dumps(self.manifest))

    def test_checksum_match_requires_registered_pair(self):
        xdf = digest(self.xdf)
        matched = project.match_checksum_profile(self.binary, xdf)
        self.assertEqual(set(matched), {'revision', 'profile', 'reviews', 'sha256'})
        self.assertEqual(matched['revision'], 1)
        self.assertIsNone(project.match_checksum_profile(self.binary, 'other'))
        self.assertIsNone(project.match_checksum_profile(self.binary + b'x', xdf))
        self.manifest['sha256']['profile'] = '0'*64
        self.pointer.write_text(json.dumps(self.manifest))
        with self.assertRaisesRegex(ValueError, 'hashes'):
            project.match_checksum_profile(self.binary, xdf)
        self.config.unlink()
        self.assertIsNone(project.match_checksum_profile(self.binary, xdf))

    def test_refresh_and_bounds(self):
        bundle = project.load_latest()
        self.assertEqual(bundle['reviews'], {'1':['z']})
        self.assertEqual(base64.b64decode(bundle['bin']),self.binary)
        self.assertNotIn(str(self.root),json.dumps(bundle))
        self.publish(2)
        self.assertEqual(project.load_latest()['revision'],2)
        for name in ['../demo.xdf','..\\demo.xdf','file:///demo.xdf','bad.xml']:
            self.manifest['names']['xdf'] = name
            self.pointer.write_text(json.dumps(self.manifest))
            with self.assertRaises(ValueError):project.load_latest()
        self.publish(3)
        self.manifest['sha256']['profile'] = '0'*64
        self.pointer.write_text(json.dumps(self.manifest))
        with self.assertRaisesRegex(ValueError,'hashes'):project.load_latest()
        self.config.unlink()
        with self.assertRaisesRegex(ValueError,'registered'):project.load_latest()

    def test_authenticated_staging_preserves_dirty_editor(self):
        server = make_server(0)
        threading.Thread(target=server.serve_forever,daemon=True).start()
        self.addCleanup(server.server_close)
        self.addCleanup(server.shutdown)
        origin = f'http://127.0.0.1:{server.server_port}'
        with urlopen(origin) as resp:
            html = resp.read().decode()
            self.assertIn('id="open-latest"',html)
            token = re.search('name="ocs-token" content="([^"]+)"',html)[1]

        def post(endpoint='latest-project', payload=None, caller=origin, key=token):
            headers = {'Origin':caller,'X-OCS-Token':key,'Content-Type':'application/json'}
            with urlopen(Request(origin+'/api/'+endpoint,json.dumps(payload or {}).encode(),headers)) as resp:
                return json.load(resp)
        for options in [dict(caller='https://invalid.example'),dict(key='wrong'),dict(payload={'path':'demo.bin'})]:
            with self.assertRaises(HTTPError):post(**options)
        pair = post()
        self.assertIsNone(server.editor)
        opened = post('open',dict(xdf=pair['xdf'],bin=pair['bin']))
        key = opened['items'][1]['fields'][0]['key']
        post('edit',{'changes':[{'key':key,'index':0,'value':2.1}]})
        before = post('save')
        self.assertTrue(before['receipt']['changes'])
        for kwargs in [dict(caller=''), dict(key='wrong'), dict(payload={'profile':'override'})]:
            with self.assertRaises(HTTPError):
                post('checksum-profile', **kwargs)
        match = post('checksum-profile')['match']
        self.assertEqual(match['profile'], pair['profile'])
        self.assertNotIn('bin', match)
        self.assertNotIn('xdf', match)
        self.assertEqual(before,post('save'))
        self.assertEqual(post()['revision'],1)
        (self.root/'work/v11/target.bin').write_bytes(b'wrong')
        with self.assertRaises(HTTPError):post()
        self.assertEqual(before['bin'],post('save')['bin'])
        post('undo')
        self.assertEqual(post('save')['bin'],pair['bin'])

