"""Run only inside an isolated Xvfb display, with a disposable real editor."""
import json, os, subprocess, sys, time, tkinter as tk
from pathlib import Path
assert 'Xvfb '+os.environ['DISPLAY']+' ' in subprocess.check_output(['pgrep','-af','^Xvfb '],text=True)
root=tk.Tk()
field=tk.Text(root)
field.pack()
root.update()
field.focus_force()
root.update()
p=subprocess.Popen([sys.argv[1],'--attended'],stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True)
assert p.stdout.readline().strip()=='ready'
sample=Path(__file__).with_name('exact.txt').read_text().rstrip('\n')
base="1234567890-=[]\\;',./`"
upper='!@#$%^&*()_+{}|:"<>?~'
def send(**e):
    p.stdin.write(json.dumps(e,ensure_ascii=False)+'\n')
    p.stdin.flush()
    root.update()
def press(key,down,mods=0,glyph=None):
    send(op='key',key=key,down=down,mods=mods,glyph=glyph)
def physical(text):
    for c in text:
        key='Enter' if c=='\n' else base[upper.index(c)] if c in upper else c.lower()
        shift=int(key!=c and c!='\n')
        if shift:press('Shift',True,1)
        press(key,True,shift,c if c!='\n' else None)
        press(key,False,shift)
        if shift:press('Shift',False)
def read(expected=None):
    for _ in range(1500 if expected else 30):
        time.sleep(.01)
        root.update()
        if expected and len(field.get('1.0','end-1c'))>=len(expected): break
    return field.get('1.0','end-1c')
try:
    for name,text in [('normal',sample),('shift','AaZz'+upper+'aA'*40),('remote',sample),('unicode','v1.20.0 encrypted — café Δ 東京 🚀'),('long',(sample+'\n')*30)]:
        text=text[:5000]
        field.delete('1.0','end')
        if name=='unicode' and '--legacy' in sys.argv:continue
        if name in ['normal','shift'] or '--legacy' in sys.argv:physical(text)
        else:
            for n in range(0,len(text),32):
                send(op='text',text=text[n:n+32],receipt=n+1)
                assert p.stdout.readline().strip()==str(n+1)
        got=read(text)
        print(name,len(got),len(text),got==text,flush=True)
        assert got==text,(repr(got[:180]),repr(text[:180]))
    field.delete('1.0','end')
    physical('abcd')
    for key in ['Backspace','Home','Delete']:
        press(key,True);press(key,False)
    assert read()=='bc'
    press('Shift',True,1);press('ArrowRight',True,1);press('ArrowRight',False,1);press('Shift',False)
    physical('X')
    assert read()=='Xc'
    print('Selection, Backspace, Delete passed')
finally:
    p.stdin.close()
    p.wait(timeout=5)
    root.destroy()
