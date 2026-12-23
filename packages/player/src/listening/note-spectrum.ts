import { createFft } from "./fft";
import { A4_HZ, A4_MIDI, CENTS, FRAME, SEMITONES, SPECTRUM } from "./listening-constants";

const BINS = (SPECTRUM.highestMidi - SPECTRUM.lowestMidi) * SPECTRUM.binsPerSemitone + 1;

function binHz(bin: number): number {
  const midi = SPECTRUM.lowestMidi + bin / SPECTRUM.binsPerSemitone;
  return A4_HZ * 2 ** ((midi - A4_MIDI) / SEMITONES);
}

function interpolate(values: Float64Array, position: number): number {
  const index = Math.floor(position);
  const share = position - index;
  return (values[index] ?? 0) * (1 - share) + (values[index + 1] ?? 0) * share;
}

function highest(values: Float64Array): number {
  let best = 0;

  for (const value of values) {
    best = Math.max(best, value);
  }

  return best;
}

/** What each bin holds above the average around it, so only peaks say how the sound is tuned. */
function contrast(spectrum: Float64Array): Float64Array {
  const last = BINS - 1;

  return spectrum.map((value, bin) => {
    let sum = 0;

    for (let i = -SPECTRUM.contrastRadius; i <= SPECTRUM.contrastRadius; i += 1) {
      sum += spectrum[Math.min(last, Math.max(0, bin + i))] ?? 0;
    }

    return Math.max(0, value - sum / (SPECTRUM.contrastRadius * 2 + 1));
  });
}

/** How far the peaks sit from concert pitch, in bins. */
function tuningShift(spectrum: Float64Array): number {
  let x = 0;
  let y = 0;

  contrast(spectrum).forEach((value, bin) => {
    const angle = (2 * Math.PI * bin) / SPECTRUM.binsPerSemitone;
    x += value * Math.cos(angle);
    y += value * Math.sin(angle);
  });

  return (Math.atan2(y, x) * SPECTRUM.binsPerSemitone) / (2 * Math.PI);
}

export type NoteSpectrum = { bins: Float64Array; cents: number };

/** A spectrum on the piano's scale, moved to concert pitch, so a flat guitar reads like a tuned one. */
export function createNoteSpectrum(sampleRate: number) {
  const size = FRAME.spectrumWindow;
  const fft = createFft(size);
  const re = new Float64Array(size);
  const im = new Float64Array(size);
  const magnitudes = new Float64Array(size / 2 + 1);
  const centers = Float64Array.from({ length: BINS }, (_, bin) => (binHz(bin) * size) / sampleRate);
  const reach = 2 ** (1 / (2 * SEMITONES * SPECTRUM.binsPerSemitone));

  function fillMagnitudes(samples: Float64Array) {
    re.fill(0);
    im.fill(0);

    for (let i = 0; i < samples.length; i += 1) {
      re[i] = ((samples[i] ?? 0) * (1 - Math.cos((2 * Math.PI * i) / samples.length))) / 2;
    }

    fft.forward(re, im);

    for (let i = 0; i < magnitudes.length; i += 1) {
      magnitudes[i] = Math.hypot(re[i] ?? 0, im[i] ?? 0);
    }
  }

  function readBin(center: number): number {
    let best = interpolate(magnitudes, center);

    for (let i = Math.ceil(center / reach); i <= Math.floor(center * reach); i += 1) {
      best = Math.max(best, magnitudes[i] ?? 0);
    }

    return best;
  }

  return (samples: Float64Array): NoteSpectrum => {
    fillMagnitudes(samples);

    const raw = centers.map((center) => readBin(center));
    const top = highest(raw);
    const scaled = raw.map((value) => (top > 0 ? Math.sqrt(value / top) : 0));
    const shift = tuningShift(scaled);

    const bins = scaled.map((_, bin) =>
      interpolate(scaled, Math.min(BINS - 1, Math.max(0, bin + shift))),
    );

    return { bins, cents: (shift * CENTS) / SPECTRUM.binsPerSemitone };
  };
}
