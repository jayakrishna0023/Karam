"""Makes the four notification sounds. Needs numpy and ffmpeg: python tools/sounds.py"""
import subprocess, wave, pathlib
import numpy as np
RATE = 44100
ROOT = pathlib.Path(__file__).resolve().parent.parent
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)

def bell(midi, secs, decay, parts=((1, 1), (2, .35), (3.01, .16), (5.4, .06))):
    t = np.arange(int(secs * RATE)) / RATE
    wave_ = sum(a * np.sin(2 * np.pi * hz(midi) * m * t) * np.exp(-t * decay * (.6 + .4 * m)) for m, a in parts)
    return wave_ * np.minimum(1, t / .004)

def wood(midi, secs=.5): return bell(midi, secs, 9, ((1, 1), (3.93, .28), (9.2, .07)))

def mix(length, notes, room=.18):
    out = np.zeros(int(length * RATE))
    for at, sound, gain in notes:
        i = int(at * RATE); n = min(len(sound), len(out) - i); out[i:i + n] += sound[:n] * gain
    wet = out.copy()
    for delay, gain in ((.031, 1), (.047, .8), (.071, .6), (.113, .4)):  # a small room
        d = int(delay * RATE); wet[d:] += out[:-d] * gain * room
    fade = int(.03 * RATE); wet[-fade:] *= np.linspace(1, 0, fade)
    return wet

def buzz():
    # Follows the vibration exactly: 600 on, 150 off, three times, then 900. Each burst rings a step higher.
    notes = []
    for (start, secs), (low, high) in zip(((0, .6), (.75, .6), (1.5, .6), (2.25, .9)), ((76, 83), (78, 85), (80, 87), (83, 88))):
        for k in range(int(secs / .06)): notes.append((start + k * .06, bell(high if k % 2 else low, .22, 13), .8))
        t = np.arange(int(secs * RATE)) / RATE  # the hum of a phone on a table
        notes.append((start, np.tanh(3 * np.sin(2 * np.pi * 174 * t)) * np.minimum(1, np.minimum(t, secs - t) / .02), .22))
    notes.append((3.15, bell(88, 1, 5) + bell(83, 1, 5) + bell(76, 1, 5), .5))
    return mix(4.1, notes)

SOUNDS = {
    "message": mix(.9, [(0, wood(79), .8), (.11, wood(86), 1)]),                                   # two quick wooden taps, going up
    "buzz": buzz(),                                                                                # an urgent ring that climbs
    "reminder": mix(2.2, [(0, bell(83, 1.8, 3), .8), (.28, bell(79, 1.8, 3), .8), (.56, bell(74, 1.6, 2.6), .9)]),  # slow bells, coming down
    "cheer": mix(1.5, [(i * .075, bell(m, 1, 5), .7) for i, m in enumerate((72, 76, 79, 84, 88))]),  # a bright run upwards
}
for name, data in SOUNDS.items():
    data = data / np.abs(data).max() * (.95 if name == "buzz" else .75)
    wav = ROOT / f"{name}.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((data * 32767).astype("<i2").tobytes())
    out = ROOT / "public" / f"sound-{name}.mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-b:a", "96k", str(out)], check=True)
    (ROOT / "android/app/src/main/res/raw" / f"{name}.mp3").write_bytes(out.read_bytes()); wav.unlink()
    print(name, round(len(data) / RATE, 2), "s", out.stat().st_size, "bytes")
