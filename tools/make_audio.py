# Synthesises the card soundtrack: music-box "Silent Night" (public domain, Gruber 1818),
# a jingle-bell shake, a star glint shimmer, Santa's pop, one glass clink and a glow chime.
import os, subprocess
import numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve
import imageio_ffmpeg

SR = 44100
DUR = 74.0
OUT = os.path.join(os.path.dirname(__file__), '..', 'audio')
rng = np.random.default_rng(7)
L = np.zeros(int(SR * DUR)); R = np.zeros_like(L)

def mtof(m): return 440.0 * 2 ** ((m - 69) / 12)

def add(sig, t0, gain=1.0, pan=0.0):
    i = int(t0 * SR); n = min(len(sig), len(L) - i)
    if n <= 0: return
    l = np.cos((pan + 1) * np.pi / 4); r = np.sin((pan + 1) * np.pi / 4)
    L[i:i+n] += sig[:n] * gain * l * 1.41; R[i:i+n] += sig[:n] * gain * r * 1.41

def musicbox(f, dur=2.2, bright=1.0):
    t = np.arange(int(SR * dur)) / SR
    env = np.exp(-t * 2.6) * np.minimum(1, t / 0.003)
    s = (np.sin(2*np.pi*f*t) + 0.35*bright*np.sin(2*np.pi*2.0*f*t)*np.exp(-t*4)
         + 0.12*bright*np.sin(2*np.pi*3.01*f*t)*np.exp(-t*7)
         + 0.06*bright*np.sin(2*np.pi*5.43*f*t)*np.exp(-t*12))
    return s * env

def pad(freqs, dur):
    t = np.arange(int(SR * dur)) / SR
    env = np.minimum(1, t / 1.2) * np.minimum(1, (dur - t) / 1.2)
    s = sum(np.sin(2*np.pi*f*t + k) * (1 + 0.004*np.sin(2*np.pi*0.3*t)) for k, f in enumerate(freqs))
    return s * env / len(freqs)

def bellhit(f, dur=0.5):
    t = np.arange(int(SR * dur)) / SR
    parts = [(1, 1, 6), (2.76, .5, 9), (5.40, .3, 14), (8.93, .15, 20)]
    return sum(a*np.sin(2*np.pi*f*m*t)*np.exp(-t*d) for m, a, d in parts) * np.minimum(1, t/0.001)

def clink():
    t = np.arange(int(SR * 1.6)) / SR
    parts = [(2420, 1, 3.2), (3910, .6, 4.5), (6120, .35, 6), (7980, .2, 8), (2436, .5, 3.0)]
    s = sum(a*np.sin(2*np.pi*f*t)*np.exp(-t*d) for f, a, d in parts)
    click = rng.standard_normal(len(t)) * np.exp(-t * 400) * 0.3
    return (s + click) * np.minimum(1, t / 0.0006)

# ---------------- melody ----------------
G5, A5, B5, C6, D6, E6, F6, E5, F5, D5, C5 = 79, 81, 83, 84, 86, 88, 89, 76, 77, 74, 72
mel = [(G5,3),(A5,1),(G5,2),(E5,6),(G5,3),(A5,1),(G5,2),(E5,6),
       (D6,4),(D6,2),(B5,6),(C6,4),(C6,2),(G5,6),
       (A5,4),(A5,2),(C6,3),(B5,1),(A5,2),(G5,3),(A5,1),(G5,2),(E5,6),
       (A5,4),(A5,2),(C6,3),(B5,1),(A5,2),(G5,3),(A5,1),(G5,2),(E5,6),
       (D6,4),(D6,2),(F6,3),(D6,1),(B5,2),(C6,6),(E6,6),
       (C6,3),(G5,1),(E5,2),(G5,3),(F5,1),(D5,2),(C5,12)]
U = 0.24; START = 0.35; PASS = 144 * U   # the carol is played twice
for rep in range(2):
    t = START + rep * PASS
    for m, u in mel:
        add(musicbox(mtof(m), 2.6), t, 0.30 if rep == 0 else 0.26, pan=0.05)
        t += U * u
chords = 'C C C C G G C C F F C C F F C C G G C C C G C C'.split()
roots = {'C': 48, 'F': 53, 'G': 55}
thirds = {'C': 4, 'F': 4, 'G': 4}
for b, c in enumerate(chords * 2):
    t0 = START + b * 6 * U; r = roots[c]
    for k, iv in enumerate([0, 7, 12 + thirds[c]]):
        add(musicbox(mtof(r + iv), 2.0, 0.5), t0 + k * 2 * U, 0.12, pan=-0.25)
    add(pad([mtof(r - 12), mtof(r + 7 - 12), mtof(r + thirds[c])], 6 * U + 1.2), t0, 0.05)
# final ringing chord
for k, m in enumerate([60, 64, 67, 72, 76]):
    add(musicbox(mtof(m), 4.0, 0.6), START + 2 * PASS + k * 0.09, 0.12)

# ---------------- effects ----------------
for k in range(7):                       # little bell shake as the card opens
    add(bellhit(rng.uniform(1900, 2700)), 0.05 + k * 0.075 + rng.uniform(0, .02), 0.12 * (1 - k / 9), pan=-0.4)
tt = np.arange(int(SR * .16)) / SR       # santa pop 12.0 s
add(np.sin(2*np.pi*np.cumsum(300 + 2600*tt)/SR) * np.exp(-tt*25), 3.82, 0.10, pan=0.4)
add(clink(), 5.4, 0.32)                 # the one glass clink
for k, m in enumerate([84, 88, 91, 96]):  # glow chime 19.6 s
    add(bellhit(mtof(m), 2.5) * 0.8, 8.9 + k * 0.11, 0.09, pan=(k - 1.5) * 0.2)

# ---------------- room ----------------
n = int(SR * 2.4); it = np.arange(n) / SR
irL = rng.standard_normal(n) * np.exp(-it / 0.55); irR = rng.standard_normal(n) * np.exp(-it / 0.55)
irL /= np.sqrt((irL**2).sum()); irR /= np.sqrt((irR**2).sum())
wl = fftconvolve(L, irL)[:len(L)]; wr = fftconvolve(R, irR)[:len(R)]
L2 = L * 0.82 + wl * 0.30; R2 = R * 0.82 + wr * 0.30
fade = np.ones_like(L2); fi = int(SR * 70.5); fade[fi:] = np.linspace(1, 0, len(fade) - fi) ** 1.5
fade[:int(SR*.05)] = np.linspace(0, 1, int(SR*.05))
st = np.stack([L2 * fade, R2 * fade], 1)
st *= 0.89 / np.abs(st).max()
wav = os.path.join(OUT, 'music.wav')
wavfile.write(wav, SR, (st * 32767).astype(np.int16))
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-y', '-loglevel', 'error', '-i', wav,
                '-c:a', 'aac', '-b:a', '160k', os.path.join(OUT, 'music.m4a')], check=True)
print('ok')
