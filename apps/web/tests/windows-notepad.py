"""Only read a disposable Notepad instance created on a GitHub-hosted Windows runner."""
import ctypes as c
import hashlib
import json
import os
import subprocess
import sys
import time
from ctypes import wintypes as w

assert os.environ.get("GITHUB_ACTIONS") == "true"
assert os.environ.get("RUNNER_ENVIRONMENT") == "github-hosted"
user = c.WinDLL("user32")
user.GetForegroundWindow.restype = w.HWND
user.FindWindowExW.restype = w.HWND
user.FindWindowExW.argtypes = [w.HWND, w.HWND, w.LPCWSTR, w.LPCWSTR]
user.SendMessageW.argtypes = [w.HWND, w.UINT, w.WPARAM, w.LPARAM]
user.GetWindowThreadProcessId.argtypes = [w.HWND, c.POINTER(w.DWORD)]
user.SetForegroundWindow.argtypes = [w.HWND]
user.GetClassNameW.argtypes = [w.HWND, w.LPWSTR, c.c_int]

def owned(hwnd):
    pid = w.DWORD()
    user.GetWindowThreadProcessId(hwnd, c.byref(pid))
    return pid.value == editor.pid and editor.poll() is None

def active():
    assert owned(parent) and owned(field) and user.GetForegroundWindow() == parent

def read():
    active()
    buf = c.create_unicode_buffer(16000)
    user.SendMessageW(field, 13, len(buf), c.addressof(buf))
    return buf.value.replace("\r\n","\n")

def check(sample):
    active()
    user.SendMessageW(field, 12, 0, c.addressof(c.create_unicode_buffer("")))
    assert read() == ""
    started = time.monotonic()
    for i in range(0,len(sample),32):
        active()
        event = dict(op="text",text=sample[i:i+32],offset=i,receipt=i+1)
        adapter.stdin.write(json.dumps(event,ensure_ascii=False)+"\n")
        adapter.stdin.flush()
        assert adapter.stdout.readline().strip() == str(i+1)
        time.sleep(.01)
    for _ in range(100):
        if len(read()) >= len(sample):
            break
        time.sleep(.05)
    time.sleep(.35)
    actual = read()
    # Hash only disposable synthetic fixtures. Never emit editor contents.
    checksum = hashlib.sha256(actual.encode("utf-8")).hexdigest()
    print("Notepad digest matches",checksum == hashlib.sha256(sample.encode("utf-8")).hexdigest())
    print("Notepad expected",len(sample),"read",len(actual),"exact",actual==sample,
          "ms including settle",round(1000*(time.monotonic()-started)),flush=True)
    if actual!=sample:
        index=next((i for i,(a,b) in enumerate(zip(sample,actual)) if a!=b),min(len(sample),len(actual)))
        raise AssertionError(f"First differing position {index}")

editor = subprocess.Popen([os.path.join(os.environ["SystemRoot"],"System32","notepad.exe")])
adapter = None
try:
    parent = field = None
    for _ in range(120):
        parent = user.FindWindowExW(None,None,"Notepad",None)
        if parent and owned(parent):
            field = user.FindWindowExW(parent,None,"Edit",None)
            if field and owned(field):
                user.SetForegroundWindow(parent)
                time.sleep(.25)
                if user.GetForegroundWindow() == parent:
                    break
        time.sleep(.1)
    assert parent and field and read()==""
    if sys.argv[1]=="--session":
        print("ready",flush=True)
        for line in sys.stdin:
            expected=json.loads(line)
            time.sleep(.35)
            actual=read()
            print(f"expected={len(expected)} read={len(actual)} exact={expected==actual}",flush=True)
        sys.exit(0)
    adapter=subprocess.Popen([sys.argv[1],"--attended","--agent-priority"],
        stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding="utf-8")
    assert adapter.stdout.readline().strip()=="ready"
    fixture="Remoq v1.21.0 — encrypted! ABC xyz 123 @#$%\nRepeat: 111222333 aaa BBB. café naïve résumé € £ ✓\n"
    for _ in range(3):
        check((fixture*10)[:638])
    check(("v1.20.0 encrypted — repeated words and punctuation! 1234567890 "*20)[:638])
    for size in (255, 638, 2000, 5000):
        expected=(fixture*60)[:size]
        check(expected)
        time.sleep(1)
        assert read()==expected, "late destination write"

    def chunk(offset, text, expected):
        active()
        adapter.stdin.write(json.dumps(dict(op="text",text=text,offset=offset,receipt=11))+"\n")
        adapter.stdin.flush()
        assert adapter.stdout.readline().strip()==expected
    check("a"*32)
    chunk(32,"b"*32,"11")
    chunk(32,"b"*32,"interrupted 11")
    assert read()=="a"*32+"b"*32
    check("abc")
    user.SendMessageW(field, 0xb1, 0, 0)
    chunk(3,"wrong place","interrupted 11")
    assert read()=="abc"
    user.SendMessageW(field, 0xb1, 1, 2)
    chunk(0,"X","11")
    assert read()=="aXc"
    print("Duplicate continuation, caret shift and selection replacement passed")
finally:
    if adapter:
        adapter.stdin.close()
        adapter.wait(timeout=4)
    if editor.poll() is None:
        editor.terminate()
        editor.wait(timeout=4)
