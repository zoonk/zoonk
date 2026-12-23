"""Sounds made from scratch, so every video has its own and none needs a license."""

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 48000
_random = np.random.default_rng(3)


def band(x, low, high, order=2):
    return sosfilt(butter(order, [low, high], "band", fs=RATE, output="sos"), x)


def low(x, limit, order=2):
    return sosfilt(butter(order, limit, "low", fs=RATE, output="sos"), x)


def high(x, limit, order=2):
    return sosfilt(butter(order, limit, "high", fs=RATE, output="sos"), x)


def clock(seconds):
    return np.arange(int(seconds * RATE)) / RATE


def hiss(seconds):
    return _random.normal(size=int(seconds * RATE))


def _decay(seconds, attack, fall):
    t = clock(seconds)
    return np.minimum(1, t / attack) * np.exp(-t / fall)


def _swept(pitch):
    """A tone whose pitch moves, from its pitch at every sample."""
    return np.sin(2 * np.pi * np.cumsum(pitch) / RATE)


def _square(pitch, t, shift=0.0):
    return np.sign(np.sin(2 * np.pi * pitch * t + shift))


def _crackle(t, often):
    return (_random.random(len(t)) < often) * _random.normal(size=len(t)) * 9


# Paper


def paper_slap(pitch=1.0):
    t = clock(0.22)
    thump = np.sin(2 * np.pi * (105 * pitch + 60 * np.exp(-t * 60)) * t) * np.exp(-t / 0.035)
    flap = low(hiss(0.22), 3200 * pitch) * _decay(0.22, 0.001, 0.022)
    return 0.9 * thump + 0.55 * flap + 0.12 * band(hiss(0.22), 2500, 7000) * _decay(0.22, 0.001, 0.05)


def paper_slide(seconds=0.24):
    t = clock(seconds)
    rough = np.repeat(_random.random(int(seconds * 160) + 1), RATE // 160)[: len(t)]
    swell = np.sin(np.pi * np.minimum(1, t / seconds)) ** 1.4
    return band(hiss(seconds), 900, 5200) * swell * (0.55 + 0.6 * low(rough, 60))


def paper_turn():
    out, landing = np.zeros(int(0.6 * RATE)), int(0.2 * RATE)
    slide, slap = paper_slide(0.42), paper_slap(0.8) * 0.6
    out[: len(slide)] += slide
    out[landing : landing + len(slap)] += slap
    return out


def paper_tear():
    t = clock(0.22)
    rip = band(_crackle(t, 0.02), 900, 8000) + 0.35 * band(hiss(0.22), 1800, 7000)
    return rip * np.sin(np.pi * t / 0.22) ** 0.6


def pencil_scratch(seconds, strokes=8.5):
    t = clock(seconds)
    back_and_forth = np.abs(np.sin(np.pi * strokes * t + 1.2 * np.sin(2.1 * t))) ** 0.7
    edges = np.minimum(1, np.minimum(t / 0.03, (seconds - t) / 0.05))
    return band(hiss(seconds), 2300, 6500) * back_and_forth * edges


def marker(seconds, strokes=12):
    t = clock(seconds)
    strokes = np.abs(np.sin(np.pi * strokes * t)) ** 0.6 * np.minimum(1, (seconds - t) / 0.08)
    return (band(hiss(seconds), 500, 2400) * 0.9 + band(hiss(seconds), 2500, 5000) * 0.25) * strokes


def scissors():
    first = band(hiss(0.05), 2500, 9000) * _decay(0.05, 0.001, 0.012)
    second = band(hiss(0.07), 2000, 8000) * _decay(0.07, 0.001, 0.02) * 1.3
    return np.concatenate([first, np.zeros(int(0.05 * RATE)), second])


# Machines


def printer_feed(seconds):
    t = clock(max(0.05, seconds))
    motor = _square(118, t) * 0.5 + _square(236, t, 0.6) * 0.3
    lines = 0.55 + 0.45 * (np.sin(2 * np.pi * 29 * t) > 0)
    edges = np.minimum(1, np.minimum(t / 0.006, (t[-1] - t) / 0.012 + 0.0001))
    return (band(motor * lines, 300, 2600) + 0.35 * band(hiss(max(0.05, seconds)), 2500, 7500) * lines) * edges


def belt_motor(seconds):
    seconds = max(0.15, seconds)
    t = clock(seconds)
    pitch = 96 + 18 * np.sin(np.pi * t / seconds)
    hum = np.sign(_swept(pitch)) * 0.5 + _swept(pitch * 4) * 0.3
    edges = np.minimum(1, np.minimum(t / 0.05, (seconds - t) / 0.06 + 1e-4))
    return band(hum * (0.6 + 0.4 * (np.sin(2 * np.pi * 15 * t) > 0)), 180, 1500) * edges


def gears():
    out = 0.5 * belt_motor(0.34)
    for i in range(5):
        tooth, at = clock_tick(i % 2) * 0.8, int(i * 0.055 * RATE)
        out[at : at + len(tooth)] += tooth[: len(out) - at]
    return out


def beep(pitch=1760, seconds=0.06):
    t = clock(seconds)
    return _square(pitch, t) * np.minimum(1, np.minimum(t / 0.002, (seconds - t) / 0.01)) * 0.6


def buzz():
    t = clock(0.26)
    return (_square(138, t) + _square(146, t)) * 0.4 * np.minimum(1, np.minimum(t / 0.005, (0.26 - t) / 0.05))


# Things that land, open and ring


def clock_tick(tick=True):
    t = clock(0.09)
    pitch = 2100 if tick else 1500
    ring = np.sin(2 * np.pi * pitch * t) + 0.5 * np.sin(2 * np.pi * pitch * 2.76 * t)
    return ring * np.exp(-t / 0.009) + 0.4 * band(hiss(0.09), 1500, 6000) * np.exp(-t / 0.004)


def plip(pitch=520):
    """A small square popping up."""
    t = clock(0.05)
    tone = np.sin(2 * np.pi * pitch * t)
    return (tone + 0.35 * np.sign(tone)) * np.exp(-t / 0.012) + 0.3 * band(hiss(0.05), 1500, 5000) * np.exp(-t / 0.004)


def mouse_click():
    down = band(hiss(0.012), 1500, 7000) * 1.2
    up = band(hiss(0.012), 1000, 5000) * 0.8
    return np.concatenate([down, np.zeros(int(0.035 * RATE)), up])


def card_flip(bright=0.5):
    """One card of a split-flap board falling on the next."""
    t = clock(0.03)
    snap = band(hiss(0.03), 1400 + 1500 * bright, 5200 + 2600 * bright) * np.exp(-t / 0.0045)
    return snap + 0.5 * np.sin(2 * np.pi * (420 + 260 * bright) * t) * np.exp(-t / 0.006)


def metal_sign():
    t = clock(0.35)
    parts = ((310, 1, 0.05), (742, 0.5, 0.07), (1330, 0.3, 0.05))
    ring = sum(loud * np.sin(2 * np.pi * pitch * t) * np.exp(-t / fall) for pitch, loud, fall in parts)
    return ring + 0.5 * band(hiss(0.35), 900, 4000) * np.exp(-t / 0.01)


def phone_ring():
    t = clock(0.4)
    tone = np.sin(2 * np.pi * 400 * t) + np.sin(2 * np.pi * 450 * t)
    once = tone * np.minimum(1, np.minimum(t / 0.01, (0.4 - t) / 0.02))
    return np.concatenate([once, np.zeros(int(0.2 * RATE)), once])


def airport_chime():
    t, out, second = clock(1.1), np.zeros(int(1.5 * RATE)), int(0.28 * RATE)
    note = lambda pitch: (np.sin(2 * np.pi * pitch * t) + 0.3 * np.sin(4 * np.pi * pitch * t)) * np.exp(-t / 0.35)
    out[: len(t)] += note(659)
    out[second : second + len(t)] += note(880)
    return out


def rubber_stamp():
    t = clock(0.3)
    thud = 1.1 * np.sin(2 * np.pi * (62 + 70 * np.exp(-t * 45)) * t) * np.exp(-t / 0.06)
    pad = 0.6 * low(hiss(0.3), 1500) * _decay(0.3, 0.001, 0.03)
    return thud + pad + 0.18 * band(hiss(0.3), 1800, 5200) * _decay(0.3, 0.001, 0.02)


def block(pitch=1.0):
    """A plastic part snapping into place."""
    t = clock(0.2)
    thump = 0.9 * np.sin(2 * np.pi * (190 * pitch + 90 * np.exp(-t * 70)) * t) * np.exp(-t / 0.03)
    click = 0.5 * np.sin(2 * np.pi * 640 * pitch * t) * np.exp(-t / 0.018)
    return thump + click + 0.4 * low(hiss(0.2), 2600) * _decay(0.2, 0.001, 0.012)


def pop(pitch=1.0):
    t = clock(0.12)
    return _swept(320 * pitch + 900 * pitch * np.minimum(1, t / 0.05)) * np.exp(-t / 0.03)


def bubble():
    """A small round pop, for words that land."""
    t = clock(0.12)
    tone = np.sin(2 * np.pi * (240 * t + 500 * t * t)) * np.exp(-t / 0.022)
    return tone + 0.35 * band(hiss(0.12), 1200, 5000) * np.exp(-t / 0.004)


def saw():
    t = clock(0.42)
    teeth = 0.35 + 0.65 * np.abs(np.sin(np.pi * 31 * t))
    return band(hiss(0.42), 1300, 5200) * np.sin(np.pi * t / 0.42) ** 0.6 * teeth


def blade():
    """One clean cut through the air."""
    t = clock(0.34)
    edge = band(hiss(0.34), 2600, 9500) * np.exp(-(((t - 0.09) / 0.07) ** 2))
    return 0.8 * (edge + band(hiss(0.34), 500, 1600) * np.exp(-(((t - 0.17) / 0.09) ** 2)))


def wind(seconds):
    t = clock(seconds)
    gusts = low(hiss(seconds), 0.8, 1)
    gusts /= np.abs(gusts).max() + 1e-9
    edges = np.minimum(1, np.minimum(t / 0.25, (seconds - t) / 0.35 + 1e-4))
    return band(hiss(seconds), 260, 1500) * (0.7 + 0.5 * gusts) * edges


def tag_tap():
    """A small card laid on another."""
    t = clock(0.1)
    knock = 0.7 * np.sin(2 * np.pi * (210 + 120 * np.exp(-t * 70)) * t) * np.exp(-t / 0.02)
    return band(hiss(0.1), 700, 4200) * np.exp(-t / 0.014) + knock


def bank_note():
    t = clock(0.16)
    return (band(_crackle(t, 0.03) * 0.8, 1500, 8500) + 0.4 * band(hiss(0.16), 2200, 8000)) * np.sin(
        np.pi * t / 0.16
    ) ** 0.6


def cardboard(pitch=1.0):
    """A box or a sheet of board put down on a table."""
    t = clock(0.26)
    thump = np.sin(2 * np.pi * (118 * pitch + 70 * np.exp(-t * 50)) * t) * np.exp(-t / 0.045)
    knock = 0.6 * low(hiss(0.26), 1900 * pitch) * np.exp(-t / 0.02)
    return thump + knock + 0.15 * band(hiss(0.26), 1500, 5000) * np.exp(-t / 0.05)


def drawer():
    """A drawer that slides open and hits its stop."""
    t = clock(0.32)
    roll = 2.4 * low(hiss(0.32), 420) * np.sin(np.pi * np.minimum(1, t / 0.3))
    roll += 0.3 * band(hiss(0.32), 500, 1500) * np.abs(np.sin(55 * t))
    out = np.zeros(int(0.65 * RATE))
    out[: len(t)] = roll
    for delay, clip in ((0.1, 0.7 * paper_slap(0.7)), (0.4, paper_slap(0.6))):
        start = int(delay * RATE)
        out[start : start + len(clip)] += clip[: len(out) - start]
    return out


def whoop():
    t = clock(0.4)
    swell = np.sin(np.pi * t / 0.4)
    return _swept(220 + 520 * t / 0.4) * swell**0.8 * 0.6 + 0.3 * band(hiss(0.4), 600, 2600) * swell


def slide_whistle(seconds=0.7, up=True):
    t = clock(seconds)
    pitch = 170 + 190 * t / seconds if up else 360 - 210 * t / seconds
    return (_swept(pitch) * 0.35 + band(hiss(seconds), 400, 1600) * 0.3) * np.sin(np.pi * t / seconds) ** 0.6


def bell():
    t = clock(0.9)
    return sum(loud * np.sin(2 * np.pi * pitch * t) for pitch, loud in ((2093, 1), (4186, 0.4), (5588, 0.25))) * np.exp(
        -t / 0.22
    )


# What a cue plays in any style: clips with their delay in seconds, level in dB and side from -1 to 1. A style's own
# `SOUNDS` adds to these or replaces them. `luck` is a number from 0 to 1 that stays the same for one cue.
SOUNDS = {
    "buzz": lambda c, luck: [(buzz(), 0, -23)],
    "click": lambda c, luck: [(clock_tick(), 0, -12), (block(1.4), 0, -16)],
    "ding": lambda c, luck: [(bell(), 0, -20, 0.2)],
    "fall": lambda c, luck: [(slide_whistle(c.seconds or 0.6, up=False), 0, -21)],
    "pop": lambda c, luck: [(pop(0.8 + 0.5 * luck), 0, -20)],
    "print": lambda c, luck: [(paper_slap(1.5), 0, -27)],
    "rise": lambda c, luck: [(slide_whistle(c.seconds or 0.7), 0, -23)],
    "slap": lambda c, luck: [(paper_slap(0.8 + 0.45 * luck), 0, -16)],
    "slide": lambda c, luck: [(paper_slide(), 0, -22), (paper_slap(0.8), 0.1, -20)],
    "stamp": lambda c, luck: [(rubber_stamp(), 0, -12)],
    "tick": lambda c, luck: [(clock_tick(tick=False), 0, -30)],
}
