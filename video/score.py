"""Original 96 BPM synth score. Eight beats per scene."""
import wave
import numpy as np

rate = 48000
mix = np.zeros((30 * rate, 2))
rng = np.random.default_rng(71)

def note(time, pitch, length, volume, pan, attack=.012, noise=False):
    start = int(time * rate)
    t = np.arange(min(int(length * rate), len(mix)-start))/rate
    a = 2*np.pi*440*2**((pitch-69)/12)*t
    signal = (np.sin(a)+.26*np.sin(2.002*a)+.13*np.sin(3*a)) if not noise else rng.normal(size=len(t))
    value = volume*signal*np.minimum(1,t/attack)*np.exp(-4*t/length)
    mix[start:start+len(t)] += value[:,None]*[1-pan,1+pan]

for i,root in enumerate([38,34,41,36,34,38]):
    offset = i*5
    for n in [0,7,15 if root==38 else 16,26]:
        note(offset,root+n,5,.09,.28 if n==7 else -.18,.36)
    for j in range(8):
        time=offset+j*.625
        if j%2==0: note(time,root-5,.87,.23,0)
        note(time,root+24+[0,7,12,14,7,12,19,14][j],.7,.062,.4*(-1)**j)
        if i in (1,2,3,4):
            note(time+.3125,0,.06,.026,.27,.005,True)
            note(time,35,.24,.18,0,.005)
    if i in (2,3,4): note(offset+56/24,85,.38,.073,.1)
mix *= np.minimum(1,np.arange(len(mix))[::-1]/rate)[:,None]
with wave.open('out/score.wav','wb') as w:
    w.setparams((2,2,rate,0,'NONE',''))
    w.writeframes((mix/np.max(abs(mix))*27000).astype('<i2').tobytes())
