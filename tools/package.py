from pathlib import Path
import hashlib,json,zipfile
from source_check import ROOT,files,check
check();out=ROOT/'dist';out.mkdir(exist_ok=True)
manifest={p.relative_to(ROOT).as_posix():hashlib.sha256(p.read_bytes()).hexdigest() for p in files()}
with zipfile.ZipFile(out/'open-calibration-suite-0.10.7.zip','w',zipfile.ZIP_DEFLATED) as archive:
    for relative in manifest:archive.write(ROOT/relative,'open-calibration-suite/'+relative)
    archive.writestr('open-calibration-suite/SOURCE-MANIFEST.json',json.dumps(manifest,indent=2))
print('Created dist/open-calibration-suite-0.10.7.zip')
