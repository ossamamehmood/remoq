"""Run on disposable Xvfb only. Simulate the host with an independent X client."""
import json, os, select, subprocess, sys, time
assert 'Xvfb '+os.environ['DISPLAY']+' ' in subprocess.check_output(['pgrep','-af','^Xvfb '],text=True)
def mouse(*args):
    subprocess.run(['xdotool',*args],check=True)
p=subprocess.Popen([sys.argv[1],'--attended','--agent-priority'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
def send(op,**kw):
    p.stdin.write((json.dumps(dict(op=op,**kw))+'\n').encode())
    p.stdin.flush()
def expect(word):
    assert select.select([p.stdout],[],[],2)[0],word
    actual=p.stdout.readline().strip().decode()
    assert word==actual,(word,actual)
try:
    expect('ready')
    send('move',u=.4,v=.5,receipt=1)
    expect('1')
    send('poll')
    mouse('mousemove','50','60','mousedown','1')
    send('poll')
    expect('local')
    time.sleep(1.4)
    send('poll')
    send('text',text='never inject',receipt=2)
    expect('skipped 2')
    send('move',u=.1,v=.2,receipt=3)
    expect('skipped 3')
    mouse('mouseup','1')
    time.sleep(1.4)
    send('poll')
    expect('idle')
    send('move',u=.6,v=.5,receipt=4)
    expect('4')
    print('Local drag suppressed text and motion, released control after idle')
finally:
    p.stdin.close()
    p.wait(timeout=3)
