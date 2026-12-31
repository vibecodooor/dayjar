"""Composes and plays the film's music and paper sounds. Everything is synthesised here.

uv run --with numpy python film/score.py <cache dir> <out.wav>

One bar is 3.18 s, so that the first note lands on bar 5 and December opens bar 7.
The melody of bar 1 comes back in bar 9 over a new chord, when the first note is read again.
"""

import json
import sys
import wave
from pathlib import Path

import numpy as np

CACHE, OUT = Path(sys.argv[1]), Path(sys.argv[2])
B = json.loads((Path(__file__).resolve().parent / "beats.json").read_text())
SR, FPS = 48000, B["fps"]
LENGTH = B["frames"] / FPS
TOTAL = int(SR * LENGTH)
BAR = 3.18
BEAT = BAR / 4
random = np.random.default_rng(2027)

NOTES = {n: i for i, n in enumerate(("C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"))}


def hz(name):
    return 440 * 2 ** ((NOTES[name[:-1]] + 12 * (int(name[-1]) + 1) - 69) / 12)


class Track:
    def __init__(self):
        self.data = np.zeros((TOTAL + SR * 6, 2))

    def add(self, at, sound, gain=1.0, pan=0.0):
        start = int(at * SR)
        if start < 0 or start >= len(self.data):
            return
        sound = sound[: len(self.data) - start]
        angle = (pan + 1) * np.pi / 4
        self.data[start : start + len(sound), 0] += gain * np.cos(angle) * sound
        self.data[start : start + len(sound), 1] += gain * np.sin(angle) * sound


def band(sound, low, high, slope=2.0):
    """Smooth band filter in the frequency domain."""
    f = np.fft.rfftfreq(len(sound), 1 / SR) + 1e-6
    shape = 1 / (1 + (low / f) ** (2 * slope)) / (1 + (f / high) ** (2 * slope))
    return np.fft.irfft(np.fft.rfft(sound) * shape, len(sound))


def felt(name, velocity=0.5, seconds=4.5):
    """A felted piano string: soft hammer, slightly stretched partials, two decays."""
    f0 = hz(name)
    t = np.arange(int(seconds * SR)) / SR
    sound = np.zeros_like(t)
    bright = 1000 + 3400 * velocity
    for n in range(1, 25):
        f = f0 * n * np.sqrt(1 + 0.00035 * n * n)
        if f > 9000:
            break
        level = n**-1.0 * np.exp(-f / bright) * (0.75 + 0.5 * random.uniform())
        fast = 1.9 * (220 / f0) ** 0.45 / (1 + 0.28 * n)
        envelope = 0.72 * np.exp(-t / (0.35 * fast)) + 0.28 * np.exp(-t / (1.9 * fast))
        for detune in (-0.00022, 0.00022):
            sound += 0.5 * level * envelope * np.sin(2 * np.pi * f * (1 + detune) * t + random.uniform(0, 6.28))
    attack = 0.007 + 0.006 * (1 - velocity)
    sound *= 1 - np.exp(-t / attack)
    thump = band(random.normal(size=len(t)), 90, 420) * np.exp(-t / 0.022) * 0.10
    sound = (sound + thump) * np.clip((seconds - t) / 0.4, 0, 1)
    return sound * velocity**1.3


def strings(name, seconds, rise=1.2, fall=1.2, bright=1500):
    """A small section: five slightly different players."""
    f0 = hz(name)
    t = np.arange(int((seconds + fall) * SR)) / SR
    sides = np.zeros((2, len(t)))
    for player in range(5):
        detune = 1 + random.normal(0, 0.0016)
        vibrato = 0.0021 * np.sin(2 * np.pi * random.uniform(4.6, 5.6) * t + random.uniform(0, 6)) * np.clip(t / 1.5, 0, 1)
        phase = 2 * np.pi * np.cumsum(f0 * detune * (1 + vibrato)) / SR
        voice = np.zeros_like(t)
        for n in range(1, 14):
            if f0 * n < 7000:
                voice += np.sin(n * phase + random.uniform(0, 6)) * n**-1.1 * np.exp(-f0 * n / bright)
        pan = (player - 2) / 2.6
        sides[0] += voice * np.cos((pan + 1) * np.pi / 4)
        sides[1] += voice * np.sin((pan + 1) * np.pi / 4)
    ease = lambda x: np.clip(x, 0, 1) ** 2 * (3 - 2 * np.clip(x, 0, 1))
    return sides / 5 * ease(t / rise) * ease((seconds + fall - t) / fall)


def bell(f, seconds=1.4):
    t = np.arange(int(seconds * SR)) / SR
    sound = np.sin(2 * np.pi * f * t) * np.exp(-t / 0.42) + 0.28 * np.sin(2 * np.pi * 2.76 * f * t) * np.exp(-t / 0.13)
    return sound * (1 - np.exp(-t / 0.0025)) * np.clip((seconds - t) / 0.2, 0, 1)


def swish(seconds, low, high, peak=0.5):
    """Paper moving through air."""
    n = int(seconds * SR)
    x = np.arange(n) / n
    shape = np.where(x < peak, x / peak, (1 - x) / (1 - peak))
    rough = 1 + 0.45 * band(random.normal(size=n), 6, 45) * 12
    return band(random.normal(size=n), low, high) * np.sin(shape * np.pi / 2) ** 2 * rough


def tap(seconds, low, high, decay):
    t = np.arange(int(seconds * SR)) / SR
    return band(random.normal(size=len(t)), low, high) * np.exp(-t / decay) * (1 - np.exp(-t / 0.0006))


piano, section, sparkle, foley = Track(), Track(), Track(), Track()


def play(bar, notes, velocity=0.5):
    """notes: (beat, name) or (beat, name, velocity)"""
    for beat, name, *rest in notes:
        v = rest[0] if rest else velocity
        pan = np.clip(np.log2(hz(name) / 330) * 0.28, -0.5, 0.5)
        piano.add(bar * BAR + beat * BEAT + random.normal(0, 0.005), felt(name, v), 0.5, pan)


def hold(bar, beats, names, gain, rise=1.2, fall=1.2, bright=1500):
    for name in names:
        left, right = strings(name, beats * BEAT, rise, fall, bright)
        start = int(bar * BAR * SR)
        for channel, side in enumerate((left, right)):
            room = section.data[start : start + len(side), channel]
            room += gain * side[: len(room)]


MELODY = [(0, "A4", 0.52), (0.5, "D5", 0.50), (1, "F#5", 0.60), (2, "E5", 0.54), (3, "A4", 0.44)]

# 1-4: the question, the note, the fold
play(0, [(0, "D3", 0.42), (0.02, "A3", 0.34), *MELODY])
play(1, [(0, "B2", 0.42), (0.02, "F#3", 0.34), (0, "D5", 0.50), (1, "C#5", 0.46), (1.5, "D5", 0.44), (2.5, "F#4", 0.40)])
play(2, [(0, "G2", 0.42), (0.02, "D3", 0.36), (0.5, "B3", 0.36), (1, "B4", 0.48), (2, "F#5", 0.54), (3, "D5", 0.46)])
play(3, [(0, "A2", 0.44), (0, "E3", 0.34), (0.5, "A3"), (1, "D4"), (1.5, "E4"), (2, "A4"), (2.5, "C#5"), (3, "E5", 0.56), (3.5, "A5", 0.52)], 0.44)
hold(1, 4, ("D4", "F#4"), 0.045)
hold(2, 4, ("B3", "D4", "G4"), 0.060)
hold(3, 4, ("A3", "D4", "E4"), 0.075, fall=0.7)

# 5-6: a year of moments
HALVES = (
    (4, 0, "D2", "D3", ("A3", "D4", "F#4", "A4", "D5", "F#5")),
    (4, 2, "C#2", "C#3", ("A3", "C#4", "E4", "A4", "C#5", "E5")),
    (5, 0, "B1", "B2", ("B3", "D4", "F#4", "A4", "D5", "F#5")),
    (5, 2, "G1", "G2", ("B3", "D4", "G4", "B4", "D5", "A5")),
)
for number, (bar, beat, low, root, chord) in enumerate(HALVES):
    play(bar, [(beat, low, 0.46), (beat, root, 0.46)])
    for step in range(8):
        name = chord[(0, 2, 1, 3, 2, 4, 3, 5)[step]]
        play(bar, [(beat + step / 4, name, 0.36 + 0.02 * step / 8 + 0.045 * number)])
play(4, [(0, "F#5", 0.66), (1, "A5", 0.60), (2, "E5", 0.58), (3, "A5", 0.56)])
play(5, [(0, "D5", 0.64), (0, "B5", 0.58), (1, "A5", 0.60), (2, "B5", 0.66), (3, "D6", 0.62)])
hold(4, 2, ("D3", "A3", "D4", "F#4"), 0.105, 0.9, 0.8, 1800)
hold(4 + 0.5, 2, ("C#3", "A3", "C#4", "E4"), 0.120, 0.6, 0.8, 2000)
hold(5, 2, ("B2", "A3", "D4", "F#4", "A4"), 0.125, 0.6, 0.8, 2200)
hold(5 + 0.5, 2, ("G2", "B3", "D4", "G4", "B4"), 0.140, 0.6, 0.55, 2500)

# 7: December, sealed. 8: the first note finds its way up.
play(6, [(0, "E2", 0.44), (0.02, "B2", 0.36), (0, "G4", 0.46), (1, "D5", 0.40)])
hold(6, 3, ("E3", "B3", "G4"), 0.052, 1.0, 1.4, 900)
play(6, [(2.5, "B4", 0.38), (3, "D5", 0.42), (3.5, "F#5", 0.44)])
play(7, [(0, "B2", 0.46), (0.5, "D4"), (0.75, "E4"), (1, "F#4"), (1.25, "A4", 0.54), (1.5, "D5", 0.60)], 0.48)
play(7, [(2, "A2", 0.46), (2, "E3", 0.38), (2.25, "D5", 0.46), (2.75, "E5", 0.50), (3.25, "A5", 0.46)])
hold(7, 2, ("B2", "F#3", "D4", "F#4"), 0.085, 1.0, 0.8, 1600)
hold(7 + 0.5, 2, ("A2", "E3", "D4", "A4"), 0.095, 0.7, 0.8, 1700)

# 9-10: the same melody, home at the name
play(8, [(0, "G2", 0.46), (0.02, "D3", 0.38), (0.25, "B3", 0.36)] + [(beat, name, v + 0.05) for beat, name, v in MELODY[:3]])
hold(8, 2.5, ("G2", "D3", "B3", "F#4"), 0.095, 0.8, 0.9, 1700)
# The last chord waits for the name to appear.
HOME = (B["wordmark"] / FPS - 8 * BAR) / BEAT
play(8, [(HOME + beat, *note) for beat, *note in ((0, "D2", 0.50), (0, "D3", 0.48), (0.02, "A3", 0.42), (0.04, "E4", 0.40), (0.06, "F#4", 0.44), (0.08, "A4", 0.46), (0.1, "D5", 0.58), (1.25, "A5", 0.36), (1.75, "D6", 0.34))])
hold(8 + HOME / 4, 2.6, ("D3", "A3", "D4", "F#4", "E4"), 0.090, 0.6, 1.4, 1700)

# Small bells, one for each slip of the thinning and thickening rain
landed = json.loads((CACHE / "landed.json").read_text())
scale = {0: ("D6", "F#6", "A6"), 1: ("C#6", "E6", "A6"), 2: ("D6", "F#6", "B6"), 3: ("D6", "G6", "B6")}
last = -1.0
for frame in landed:
    at = frame / FPS + random.uniform(0, 1 / FPS)
    foley.add(at + 0.12, tap(0.06, 900, 5200, 0.006 + 0.005 * random.uniform()), 0.055 * random.uniform(0.5, 1), random.uniform(-0.5, 0.5))
    grid = round(at / (BEAT / 4)) * BEAT / 4
    if grid > last and at > 4 * BAR:
        half = int(np.clip((grid - 4 * BAR) // (2 * BEAT), 0, 3))
        sparkle.add(grid, bell(hz(random.choice(scale[half]))), random.uniform(0.024, 0.052), random.uniform(-0.7, 0.7))
        last = grid


def at(beat):
    return B[beat] / FPS


# Paper, glass, cork
for k in range(3):
    foley.add(0.05 + k * 0.52, swish(0.62, 500, 3200), 0.030 - 0.006 * k, 0.35 - 0.2 * k)
foley.add(at("sheetLands") - 0.03, tap(0.2, 180, 2200, 0.020), 0.14, 0.2)
count = 59
for k in range(count):
    x = k / count
    when = at("typingStart") + (at("typingEnd") - at("typingStart")) * (x * 0.86 + (0.14 if k >= 28 else 0))
    foley.add(when + random.normal(0, 0.008), tap(0.04, 1200, 4200, 0.004), 0.035 * random.uniform(0.6, 1), -0.2 + 0.4 * x)
foley.add(at("press") + 0.05, tap(0.12, 250, 1800, 0.010), 0.13, -0.2)
foley.add(at("foldAcross") + 0.15, swish(0.80, 700, 5200, 0.6), 0.085, 0.15)
foley.add(at("foldAcrossEnd") - 0.12, tap(0.12, 600, 4200, 0.014), 0.09, -0.1)
foley.add(at("foldDown") + 0.15, swish(0.72, 800, 5600, 0.62), 0.080, -0.05)
foley.add(at("foldDownEnd") - 0.14, tap(0.12, 700, 4800, 0.013), 0.10, 0.0)
foley.add(at("lift") + 0.35, swish(0.9, 350, 2000), 0.040)
for f, level, decay in ((2093, 0.050, 0.5), (3951, 0.022, 0.3), (6270, 0.010, 0.16)):
    t = np.arange(int(1.6 * SR)) / SR
    foley.add(at("land") - 0.03, np.sin(2 * np.pi * f * t) * np.exp(-t / decay) * (1 - np.exp(-t / 0.001)), level, 0.05)
foley.add(at("land") - 0.03, tap(0.12, 400, 3000, 0.014), 0.10)
tearing = swish(0.30, 1500, 7500, 0.35) * (1 + 1.4 * (random.uniform(size=int(0.30 * SR)) > 0.985))
foley.add(at("sealBreaks") - 0.16, tearing, 0.16, -0.25)
t = np.arange(int(0.35 * SR)) / SR
pop = np.sin(2 * np.pi * np.cumsum(120 + 260 * np.exp(-t / 0.018)) / SR) * np.exp(-t / 0.045)
foley.add(at("sealBreaks") + 0.16, pop, 0.20)
foley.add(at("swimStart") + 0.1, swish(1.7, 700, 4200, 0.65), 0.050, 0.1)
foley.add(at("unfoldDown") + 0.12, swish(0.75, 800, 5600, 0.5), 0.070)
foley.add(at("unfoldAcross") + 0.12, swish(0.85, 700, 5200, 0.55), 0.080, 0.15)
foley.add(at("pullBack") + 1.72, tap(0.2, 180, 2200, 0.020), 0.06, -0.3)


def room(data, seconds, damp, predelay):
    """A warm room from decaying noise. High frequencies fade first."""
    n = int(seconds * SR)
    t = np.arange(n) / SR
    wet = np.zeros_like(data)
    for channel in range(2):
        noise = random.normal(size=n)
        impulse = 0.6 * band(noise, 120, damp) * np.exp(-6.9 * t / seconds) + 0.4 * band(noise, 120, damp * 0.4) * np.exp(-5 * t / seconds)
        impulse = np.concatenate([np.zeros(int(predelay * SR)), impulse * (1 - np.exp(-t / 0.006))])
        impulse /= np.sqrt((impulse**2).sum())
        size = len(data) + len(impulse)
        wet[:, channel] = np.fft.irfft(np.fft.rfft(data[:, channel], size) * np.fft.rfft(impulse, size), size)[: len(data)]
    return wet


mix = piano.data * 0.95 + section.data * 1.0 + sparkle.data + foley.data * 0.8
mix += 0.34 * room(piano.data, 2.8, 4200, 0.022) + 0.40 * room(section.data, 3.0, 3600, 0.02)
mix += 0.85 * room(sparkle.data, 3.2, 7000, 0.02) + 0.22 * room(foley.data, 1.4, 5200, 0.012)
mix = np.stack([band(mix[:, c], 32, 15000) for c in (0, 1)], 1)[:TOTAL]
time = np.arange(TOTAL) / SR
mix *= (np.clip(time / 0.01, 0, 1) * np.clip((LENGTH - time) / 1.1, 0, 1) ** 1.5)[:, None]
mix = np.tanh(mix / np.abs(mix).max() * 1.15) * 0.80
OUT.parent.mkdir(parents=True, exist_ok=True)
with wave.open(str(OUT), "wb") as file:
    file.setnchannels(2)
    file.setsampwidth(3)
    file.setframerate(SR)
    samples = np.round(mix * (2**23 - 1)).astype("<i4")
    file.writeframes(samples.reshape(-1, 1).view(np.uint8).reshape(-1, 4)[:, :3].tobytes())
print("wrote", OUT, "peak", round(float(np.abs(mix).max()), 3))
