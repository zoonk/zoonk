import { createFft } from "./fft";
import { A4_HZ, A4_MIDI, FRAME, PITCH, SEMITONES } from "./listening-constants";

/** `clarity` is 1 for a perfectly periodic sound. */
export type Pitch = { clarity: number; midi: number };

export function hzToMidi(hz: number): number {
  return A4_MIDI + SEMITONES * Math.log2(hz / A4_HZ);
}

function highestIndex(values: Float64Array, from: number, to: number): number {
  let best = from;

  for (let i = from; i < to; i += 1) {
    if ((values[i] ?? 0) > (values[best] ?? 0)) {
      best = i;
    }
  }

  return best;
}

/** One index per hump: the highest lag between two crossings of zero. */
function humpTops(curve: Float64Array, from: number, to: number): number[] {
  const tops: number[] = [];
  let i = 1;

  while (i < to && (curve[i] ?? 0) > 0) {
    i += 1;
  }

  while (i < to) {
    while (i < to && (curve[i] ?? 0) <= 0) {
      i += 1;
    }

    const start = i;

    while (i < to && (curve[i] ?? 0) > 0) {
      i += 1;
    }

    const top = highestIndex(curve, start, i);

    if (i > start && i < to && top >= from) {
      tops.push(top);
    }
  }

  return tops;
}

const PARABOLA = 4;

function refine(curve: Float64Array, index: number): { lag: number; value: number } {
  const before = curve[index - 1] ?? 0;
  const at = curve[index] ?? 0;
  const after = curve[index + 1] ?? 0;
  const bend = before - 2 * at + after;

  if (bend === 0) {
    return { lag: index, value: at };
  }

  const shift = (before - after) / (2 * bend);
  return { lag: index + shift, value: at - ((before - after) * shift) / PARABOLA };
}

/** McLeod's pitch method: the normalized square difference of the window with itself, lag by lag. */
export function createPitchDetector(sampleRate: number) {
  const size = FRAME.pitchWindow;
  const fft = createFft(size * 2);
  const re = new Float64Array(size * 2);
  const im = new Float64Array(size * 2);
  const curve = new Float64Array(size);
  const longest = Math.min(size - 1, Math.ceil(sampleRate / PITCH.minHz));
  const shortest = Math.floor(sampleRate / PITCH.maxHz);

  function fillCurve(window: Float64Array) {
    re.fill(0);
    im.fill(0);
    re.set(window);
    fft.forward(re, im);

    for (let i = 0; i < re.length; i += 1) {
      re[i] = (re[i] ?? 0) ** 2 + (im[i] ?? 0) ** 2;
      im[i] = 0;
    }

    fft.forward(re, im);

    let energy = (2 * (re[0] ?? 0)) / re.length;

    for (let lag = 0; lag <= longest; lag += 1) {
      if (lag > 0) {
        energy -= (window[lag - 1] ?? 0) ** 2 + (window[size - lag] ?? 0) ** 2;
      }

      curve[lag] = energy > 0 ? (2 * (re[lag] ?? 0)) / re.length / energy : 0;
    }
  }

  function readPitch(window: Float64Array): Pitch | null {
    fillCurve(window);

    const tops = humpTops(curve, shortest, longest);
    const highest = Math.max(0, ...tops.map((top) => curve[top] ?? 0));
    const first = tops.find((top) => (curve[top] ?? 0) >= highest * PITCH.firstPeakShare);

    if (first === undefined) {
      return null;
    }

    const { lag, value } = refine(curve, first);
    return { clarity: Math.min(1, value), midi: hzToMidi(sampleRate / lag) };
  }

  return readPitch;
}
