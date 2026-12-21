"""Render six timed lines using Piper and the en_US-lessac-medium voice."""
import os
import wave
from pathlib import Path

import numpy as np
from piper_tts import PiperVoice, SynthesisConfig

lines = [
    "Bring your AI agent to your desktop.",
    "Say it needs to click a button. First, it asks you.",
    "Check the request. Allow the click, or say no.",
    "One approval means one action. The next one needs your permission.",
    "You can disconnect at any time.",
    "Remoq. Your desktop. Your call.",
]

voice = PiperVoice.load(os.environ["PIPER_MODEL"])
rate = voice.config.sample_rate
track = np.zeros(rate * 30)
cues = ["WEBVTT\n"]

def stamp(seconds):
    return f"00:00:{seconds:06.3f}"

for i, line in enumerate(lines):
    spoken = line.replace("Remoq", "Reh-mock").replace("AI ", "A I ")
    config = SynthesisConfig(length_scale=1.12, noise_scale=0.45)
    chunks = [chunk.audio_float_array for chunk in voice.synthesize(spoken, config)]
    gap = np.zeros(round(rate * .23))
    samples = np.concatenate([np.concatenate((chunk, gap)) for chunk in chunks])
    active = np.where(np.abs(samples) > .004)[0]
    samples = samples[max(0,active[0]-900):active[-1]+1800]
    length = len(samples) / rate
    print(i, length)
    if length > 4.65:
        raise ValueError("Line exceeds scene duration")
    start = i * 5 + (5 - length) * .45
    pos = round(start * rate)
    track[pos:pos+len(samples)] = samples / np.max(abs(samples))
    cues.append(f"{stamp(start)} --> {stamp(start+length)}\n{line}\n")

with wave.open("out/narration.wav", "wb") as w:
    w.setparams((1, 2, rate, 0, "NONE", ""))
    w.writeframes((track * 28000).astype("<i2").tobytes())
Path("../apps/web/public/film/english.vtt").write_text("\n".join(cues))
