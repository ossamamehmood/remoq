"""Exercise the installed Linux tools on an isolated Xvfb runner."""
import json
import subprocess
import time

server = subprocess.Popen(["Remoq-Linux-x64/remoq","agent","mcp"],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)

def send(tool):
    server.stdin.write(json.dumps({"jsonrpc":"2.0","id":1,"method":"tools/call","params":{"name":tool}})+"\n")
    server.stdin.flush()

def reply():
    return json.loads(server.stdout.readline())["result"]

try:
    send("remoq_connect")
    window = subprocess.check_output(["xdotool","search","--onlyvisible","--sync","--name","Remoq"],timeout=12,text=True).splitlines()[0]
    time.sleep(.5)
    subprocess.run(["xdotool","windowfocus",window,"key","Escape"],check=True)
    assert reply()["isError"]
    send("remoq_screenshot")
    assert reply()["isError"]
finally:
    server.terminate()
    server.wait()
