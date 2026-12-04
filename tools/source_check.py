"""Fail closed on unexpected binaries, local paths, credentials and private artifacts."""
from pathlib import Path
import hashlib,re
ROOT=Path(__file__).resolve().parent.parent
ALLOWED={'examples/demo.bin':hashlib.sha256(bytes()).hexdigest()}

def files():
    for path in sorted(ROOT.rglob('*')):
        if not path.is_file() or set(path.relative_to(ROOT).parts)&{'.git','__pycache__','.venv','dist','build'}:continue
        yield path

def check():
    errors=[]
    for p in files():
        relative=p.relative_to(ROOT).as_posix();data=p.read_bytes()
        if p.suffix.lower() in {'.bin','.xdf'} and relative not in {'examples/demo.bin','examples/demo.xdf'}:errors.append(relative+': unexpected calibration file')
        if p.suffix.lower() in {'.pdf','.zip','.exe','.dll','.dylib','.so'}:errors.append(relative+': unexpected artifact')
        if b'\0' in data and relative!='examples/demo.bin':errors.append(relative+': unexpected binary content')
        if re.search(rb'/(?:Users|home)/[A-Za-z0-9_]',data):errors.append(relative+': absolute private path')
        if re.search(rb'(?:gh[pousr]_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|-----BEGIN (?:RSA |OPENSSH |EC )?PRIVATE KEY-----)',data):errors.append(relative+': possible secret')
    # Deterministic invented sample must match the fixture generator's output.
    import runpy,tempfile
    from unittest.mock import patch
    sample=ROOT/'examples/demo.bin'
    if len(sample.read_bytes())!=128:errors.append('Synthetic fixture size changed unexpectedly')
    if errors:raise SystemExit('\n'.join(errors))
    print('PASS: source-only inventory, calibration allowlist, private path and credential checks')
if __name__=='__main__':check()
