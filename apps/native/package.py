"""Package a pinned Electron distribution plus the bundled local UI and Rust helper."""
import json,hashlib,platform,sys,subprocess,shutil,os,plistlib
from pathlib import Path
here=Path(__file__).resolve().parent
root=here.parents[1]
system=sys.argv[1] if len(sys.argv)>1 else {'Windows':'win32','Darwin':'darwin','Linux':'linux'}[platform.system()]
arch='arm64' if platform.machine().lower()=='arm64' else 'x64'
cross=system=='darwin' and os.environ.get('ELECTRON_INSTALL_ARCH')=='arm64' and arch=='x64'
if cross: arch='arm64'
out=here/'dist'/f'Remoq-{system}-{arch}'
if out.exists(): raise SystemExit(f'Choose a clean build directory. Already exists: {out}')
if len(sys.argv)>2:
    archive=Path(sys.argv[2])
    checks=json.loads((here/'node_modules/electron/checksums.json').read_text(encoding='utf-8'))
    assert hashlib.sha256(archive.read_bytes()).hexdigest()==checks[archive.name]
    shutil.unpack_archive(archive,out)
else:
    subprocess.run(['node','-e','require("electron")'],cwd=here,check=True)
    shutil.copytree(here/'node_modules/electron/dist',out,symlinks=True)
suffix='.exe' if system=='win32' else ''
if system=='darwin':
    bundle=out/'Remoq.app'
    (out/'Electron.app').rename(bundle)
    resources=bundle/'Contents/Resources'
    info=bundle/'Contents/Info.plist'
    data=plistlib.loads(info.read_bytes())
    data.update(CFBundleName='Remoq Direct',CFBundleDisplayName='Remoq Direct',CFBundleIdentifier='app.remoq.direct',CFBundleShortVersionString='1.20.0',NSScreenCaptureUsageDescription='Share the display with your approved guest.')
    data["NSMicrophoneUsageDescription"]="Speak to the other participant in an accepted Remoq voice call."
    info.write_bytes(plistlib.dumps(data))
else:
    resources=out/'resources'
    (out/('electron'+suffix)).rename(out/('Remoq'+suffix))
(resources/'default_app.asar').unlink(missing_ok=True)
dest=resources/'app'
dest.mkdir()
for f in ['package.json','main.cjs','update.cjs','preload.cjs','toolbar.html','pointer.html','bar.cjs','panel.html']:
    shutil.copy2(here/f,dest/f)
assert '127.0.0.1:9012' not in (dest/'panel.html').read_text(encoding='utf-8')
target=root/'target'
if cross: target=target/'aarch64-apple-darwin'
if system=='win32' and platform.system()!='Windows':target=target/'x86_64-pc-windows-gnu'
shutil.copy2(target/'release'/('remoq-input'+suffix),resources)
cli=target/'release'/('remoq'+suffix)
shutil.copy2(cli, (bundle/'Contents/MacOS' if system=='darwin' else resources)/cli.name)
shutil.copy2(root/'LICENSE' ,out/'REMOQ-LICENSE')
shutil.copy2(here/'README.md',out/'README.md')
if system=='darwin':
    for binary in [bundle/'Contents/MacOS/Electron', resources/'remoq-input', bundle/'Contents/MacOS/remoq']:
        subprocess.run(['lipo',str(binary),'-verify_arch','arm64' if arch=='arm64' else 'x86_64'],check=True)
    subprocess.run(['codesign','--force','--deep','-s','-',str(bundle)],check=True)
    subprocess.run(['codesign','--verify','--deep',str(bundle)],check=True)
print(out)
