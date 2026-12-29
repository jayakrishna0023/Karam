"""Makes the four notification sounds. Needs numpy and ffmpeg: python tools/sounds.py"""
import subprocess, wave, pathlib
import numpy as np
RATE = 44100
ROOT = pathlib.Path(__file__).resolve().parent.parent
hz = lambda midi: 440 * 2 ** ((midi - 69) / 12)

rng = np.random.default_rng(2027)
time = lambda secs: np.arange(int(secs * RATE)) / RATE

def kalimba(midi, secs=1.4):  # a thumb piano: warm, with a short metallic tick
    t = time(secs); f = hz(midi)
    return (np.sin(2 * np.pi * f * t) * np.exp(-t * 4.5) + .3 * np.sin(4 * np.pi * f * t) * np.exp(-t * 8) + .16 * np.sin(2 * np.pi * f * 5.42 * t) * np.exp(-t * 28)) * np.minimum(1, t / .003)

def glass(midi, secs=1.8):  # a music box
    t = time(secs); f = hz(midi)
    return sum(a * np.sin(2 * np.pi * f * m * t) * np.exp(-t * d) for m, a, d in ((1, 1, 3), (2, .3, 5), (4, .22, 8), (6.8, .06, 16))) * np.minimum(1, t / .002)

def string(midi, secs=1.6):  # two slightly different plucked strings, like a santoor
    t = time(secs); out = 0
    for cents in (-3, 3):
        f = hz(midi + cents / 100)
        out = out + sum(np.sin(2 * np.pi * f * k * t * (1 + .00012 * k * k)) * np.exp(-t * (2.2 + 1.3 * k)) / k ** 1.15 for k in range(1, 11))
    return out * .6 * np.minimum(1, t / .0015)

def flute(midi, secs, slide=0):  # a bamboo flute: breath, a slide into the note, vibrato that arrives late
    t = time(secs); bend = slide * np.exp(-t * 16) + .14 * np.sin(2 * np.pi * 5.2 * t) * np.clip((t - .22) / .3, 0, 1)
    phase = 2 * np.pi * np.cumsum(hz(midi + bend)) / RATE
    tone = np.sin(phase) + .32 * np.sin(2 * phase) + .13 * np.sin(3 * phase) + .04 * np.sin(4 * phase)
    breath = np.convolve(rng.normal(size=len(t)), np.ones(9) / 9, "same") * (.015 + .12 * np.exp(-t * 30))
    return (tone + breath) * np.minimum(1, t / .05) * np.minimum(1, (secs - t) / .09)

def drum(midi=43, secs=.35):  # a soft hand drum
    t = time(secs); return np.sin(2 * np.pi * np.cumsum(hz(midi) * (1 + .9 * np.exp(-t * 45))) / RATE) * np.exp(-t * 11) * np.minimum(1, t / .002)

def mix(length, notes, room=.2):  # stereo, in a small bright room
    dry = np.zeros((2, int(length * RATE)))
    for at, sound, gain, *pan in notes:
        i = int(at * RATE); n = min(len(sound), dry.shape[1] - i); sound = sound * np.minimum(1, np.arange(len(sound), 0, -1) / (.12 * RATE)); p = pan[0] if pan else 0
        dry[0, i:i + n] += sound[:n] * gain * np.sqrt((1 - p) / 2); dry[1, i:i + n] += sound[:n] * gain * np.sqrt((1 + p) / 2)
    t = time(1.1); size = dry.shape[1] + len(t); out = []
    for side in dry:
        tail = np.convolve(rng.normal(size=len(t)), np.ones(5) / 5, "same") * np.exp(-t * 5.5) * np.minimum(1, t / .012); tail /= np.sqrt((tail ** 2).sum())
        out.append(side + room * np.fft.irfft(np.fft.rfft(side, size) * np.fft.rfft(tail, size), size)[:len(side)])
    fade = int(.25 * RATE); out = np.array(out); out[:, -fade:] *= np.linspace(1, 0, fade)
    return out

# All four grow from the same five notes, D E F# A B, so they sound like one family. No two share an instrument.
D, E, Fs, A, B = 74, 76, 78, 81, 83

def buzz():  # a ringtone: strings over a hand drum, the second line climbing higher than the first
    beat = .25; line = [D, Fs, A, None, B, A, Fs, A, D + 12, None, B, A, Fs, A, B, None,
                        D + 12, E + 12, Fs + 12, None, E + 12, D + 12, B, D + 12, A, B, D + 12, None, D + 12]
    notes = [(i * beat, string(m), .8, .25 if i % 2 else -.25) for i, m in enumerate(line) if m]
    notes += [(i * beat, string(m - 12), .3) for i, m in enumerate(line) if m]
    notes += [(i * beat, drum(), .85 if i % 8 == 0 else .55) for i in range(0, 29) if i % 8 in (0, 3, 6)]
    return mix(8.4, notes)

SOUNDS = {
    "message": mix(1.9, [(at, kalimba(m), g, p) for at, m, g, p in ((0, A, .7, -.3), (.13, D + 12, .85, .3), (.26, B, .7, -.2), (.46, Fs + 12, 1, .2))]),
    "buzz": buzz(),
    "reminder": mix(4.4, [(0, flute(Fs, .62, -1), .5), (.6, flute(A, .5, -.6), .55), (1.08, flute(B, .34), .5), (1.4, flute(A, .5), .5), (1.88, flute(E, .4, .8), .5), (2.26, flute(D, 1.5, .8), .55)]
                         + [(at, string(m - 12, 2), .3, p) for at, m, p in ((0, D, -.5), (.6, Fs, .5), (1.4, A, -.5), (2.26, D, .5), (2.4, A, -.3))]),
    "cheer": mix(3.1, [(i * .11, glass(m), .7, (-.4, .4)[i % 2]) for i, m in enumerate((D, Fs, A, D + 12, B, D + 12, E + 12, Fs + 12))]
                      + [(1.02, glass(A + 12, 2), .8), (1.02, glass(Fs + 12, 2), .5, -.4), (1.02, glass(D + 12, 2), .5, .4)]),
}
for name, data in SOUNDS.items():
    data = data / np.abs(data).max() * {"buzz": .97, "reminder": .55}.get(name, .85)
    wav = ROOT / f"{name}.wav"
    with wave.open(str(wav), "wb") as w:
        w.setnchannels(2); w.setsampwidth(2); w.setframerate(RATE); w.writeframes((data.T * 32767).astype("<i2").tobytes())
    out = ROOT / "public" / f"sound-{name}.mp3"
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", str(wav), "-b:a", "112k", str(out)], check=True)
    (ROOT / "android/app/src/main/res/raw" / f"{name}.mp3").write_bytes(out.read_bytes()); wav.unlink()
    print(name, round(data.shape[1] / RATE, 2), "s", out.stat().st_size, "bytes")
