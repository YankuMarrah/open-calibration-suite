"""Fail closed on unexpected binaries, local paths, credentials and private artifacts."""
from pathlib import Path
import hashlib,re
ROOT=Path(__file__).resolve().parent.parent
ALLOWED={'examples/demo.bin':'e1e03119bd34164c8fbff39b7f0ca1105fb4087a3877fa9aae7601159d25a19e','examples/demo.xdf':'901fe884f69ac5d9bdfc9d88b9d1d925214603bc50d11d1e80d28bcb720b1a85'}

def files():
    for path in sorted(ROOT.rglob('*')):
        if not path.is_file() or set(path.relative_to(ROOT).parts)&{'.git','__pycache__','.venv','dist','build'}:continue
        yield path

def check():
    errors=[]
    for p in files():
        relative=p.relative_to(ROOT).as_posix();data=p.read_bytes()
        if p.name in {'ocs-project.json','project.json','checksum-profile.json','current.json'} or p.name.startswith('edit-policy-'):
            errors.append(relative+': local project data')
        if p.suffix.lower() in {'.bin','.xdf'} and relative not in {'examples/demo.bin','examples/demo.xdf'}:errors.append(relative+': unexpected calibration file')
        if p.suffix.lower() in {'.pdf','.zip','.exe','.dll','.dylib','.so','.ols','.kp'}:errors.append(relative+': unexpected artifact')
        if b'\0' in data and relative!='examples/demo.bin':errors.append(relative+': unexpected binary content')
        if re.search(rb'/(?:Users|home)/[A-Za-z0-9_]',data):errors.append(relative+': absolute private path')
        if re.search(rb'(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----)',data):errors.append(relative+': possible secret')
    for relative,expected in ALLOWED.items():
        if hashlib.sha256((ROOT/relative).read_bytes()).hexdigest()!=expected:errors.append(relative+': synthetic fixture hash mismatch')
    if errors:raise SystemExit('\n'.join(errors))
    print('PASS: source-only inventory, calibration allowlist, private path and credential checks')
if __name__=='__main__':check()
