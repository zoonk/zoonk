import {
  type SoundNote as Note,
  SOUNDS,
  SOUND_SAMPLE_RATE,
  type Sound,
  type SoundName,
} from "../../packages/ui/src/lib/sound-score.ts";

const RATE = SOUND_SAMPLE_RATE;
const SIXTY_DB = Math.log(1000);
const NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
const A4_INDEX = 57;
const A4 = 440;

type Partial = { amplitude: number; decay: number; ratio: number };

export function frequency(pitch: string): number {
  const match = /^(?<name>[A-G]#?)(?<octave>-?\d)$/u.exec(pitch);
  const index = NOTE_NAMES.indexOf(match?.groups?.name ?? "");

  if (!match?.groups || index === -1) {
    throw new Error(`Not a pitch: ${pitch}`);
  }

  const semitones = Number(match.groups.octave) * 12 + index - A4_INDEX;
  return A4 * Math.exp((semitones / 12) * Math.LN2);
}

/** A seeded generator, so every render of the score is the same file. */
function noise(seed: number): () => number {
  let state = seed >>> 0;

  return () => {
    state = (state + 1_831_565_813) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return (((value ^ (value >>> 14)) >>> 0) / 4_294_967_296) * 2 - 1;
  };
}

function fade(seconds: number, time: number): number {
  if (time >= seconds) {
    return 1;
  }

  return 0.5 - 0.5 * Math.cos((Math.PI * time) / seconds);
}

function decayAt(decay: number, time: number): number {
  return Math.exp((-SIXTY_DB * time) / decay);
}

function lengthOf(decay: number): number {
  return Math.ceil(decay * 1.05 * RATE);
}

/** Partials over one pitch, each fading at its own rate; the pitch may slide or wobble. */
function partials({
  attack,
  glide,
  glideSeconds = 0,
  pitch,
  spectrum,
  vibrato = false,
}: {
  attack: number;
  glide?: string;
  glideSeconds?: number;
  pitch: string;
  spectrum: readonly Partial[];
  vibrato?: boolean;
}): Float64Array {
  const start = frequency(pitch);
  const end = glide ? frequency(glide) : start;
  const longest = Math.max(...spectrum.map((partial) => partial.decay));
  const out = new Float64Array(lengthOf(longest));
  const phases = spectrum.map(() => 0);

  for (let index = 0; index < out.length; index += 1) {
    const time = index / RATE;
    const slide = glideSeconds > 0 ? Math.min(1, time / glideSeconds) : 1;
    const eased = 1 - (1 - slide) * (1 - slide);

    const wobble = vibrato
      ? Math.exp((0.45 / 12) * Math.LN2 * Math.sin(2 * Math.PI * 11 * time))
      : 1;

    const base = start * Math.exp(eased * Math.log(end / start)) * wobble;
    let sample = 0;

    spectrum.forEach((partial, which) => {
      phases[which] = (phases[which] ?? 0) + (2 * Math.PI * base * partial.ratio) / RATE;
      sample += partial.amplitude * decayAt(partial.decay, time) * Math.sin(phases[which] ?? 0);
    });

    out[index] = sample * fade(attack, time);
  }

  return out;
}

function lowpass(samples: Float64Array, cutoff: number): Float64Array {
  const factor = 1 - Math.exp((-2 * Math.PI * cutoff) / RATE);
  const out = new Float64Array(samples.length);
  let previous = 0;

  for (let index = 0; index < samples.length; index += 1) {
    previous += factor * ((samples[index] ?? 0) - previous);
    out[index] = previous;
  }

  return out;
}

/** A two-pole band around `center`, for the clicks and the shards' hiss. */
function bandpass(samples: Float64Array, center: number, resonance: number): Float64Array {
  const omega = (2 * Math.PI * center) / RATE;
  const alpha = Math.sin(omega) / (2 * resonance);
  const norm = 1 + alpha;
  const b0 = alpha / norm;
  const a1 = (-2 * Math.cos(omega)) / norm;
  const a2 = (1 - alpha) / norm;
  const out = new Float64Array(samples.length);
  let x1 = 0;
  let x2 = 0;
  let y1 = 0;
  let y2 = 0;

  for (let index = 0; index < samples.length; index += 1) {
    const x0 = samples[index] ?? 0;
    const y0 = b0 * x0 - b0 * x2 - a1 * y1 - a2 * y2;
    x2 = x1;
    x1 = x0;
    y2 = y1;
    y1 = y0;
    out[index] = y0;
  }

  return out;
}

function burst({
  center,
  decay,
  resonance,
  seconds,
  seed,
}: {
  center: number;
  decay: number;
  resonance: number;
  seconds: number;
  seed: number;
}): Float64Array {
  const random = noise(seed);
  const raw = new Float64Array(Math.ceil(seconds * RATE));

  for (let index = 0; index < raw.length; index += 1) {
    raw[index] = random() * decayAt(decay, index / RATE);
  }

  return bandpass(raw, center, resonance);
}

function mix(target: Float64Array, source: Float64Array, offset: number, gain = 1) {
  for (let index = 0; index < source.length && offset + index < target.length; index += 1) {
    target[offset + index] = (target[offset + index] ?? 0) + (source[index] ?? 0) * gain;
  }
}

/** A warm wooden bar: the fundamental, a quiet octave and the bar's fourth partial, which fades fast. */
function mallet(note: Note): Float64Array {
  return partials({
    attack: 0.004,
    glide: note.glide,
    glideSeconds: note.glideSeconds,
    pitch: note.pitch ?? "C5",
    spectrum: [
      { amplitude: 1, decay: note.decay, ratio: 1 },
      { amplitude: 0.1, decay: note.decay * 0.5, ratio: 2 },
      { amplitude: 0.16, decay: note.decay * 0.14, ratio: 3.98 },
    ],
  });
}

/** A small glockenspiel bar, a hair detuned against itself so it shimmers. */
function bell(note: Note): Float64Array {
  return partials({
    attack: 0.002,
    pitch: note.pitch ?? "C6",
    spectrum: [
      { amplitude: 1, decay: note.decay, ratio: 1 },
      { amplitude: 0.35, decay: note.decay, ratio: 1.0015 },
      { amplitude: 0.22, decay: note.decay * 0.5, ratio: 2 },
      { amplitude: 0.06, decay: note.decay * 0.3, ratio: 3 },
    ],
  });
}

function woodClick(seed: number): Float64Array {
  return lowpass(burst({ center: 1800, decay: 0.006, resonance: 0.8, seconds: 0.012, seed }), 3000);
}

/** A soft wooden tap that stays on its pitch. */
function wood(note: Note): Float64Array {
  const body = partials({
    attack: 0.0015,
    pitch: note.pitch ?? "A4",
    spectrum: [
      { amplitude: 1, decay: note.decay, ratio: 1 },
      { amplitude: 0.22, decay: note.decay * 0.45, ratio: 2.57 },
      { amplitude: 0.06, decay: note.decay * 0.25, ratio: 4.1 },
    ],
  });

  mix(body, woodClick(7), 0, 0.5);
  return body;
}

/** A pick's tap: a short, rounded tock with only a breath of click, soft enough to hear fifty times. */
function tap(note: Note): Float64Array {
  const body = partials({
    attack: 0.002,
    pitch: note.pitch ?? "G5",
    spectrum: [
      { amplitude: 1, decay: note.decay, ratio: 1 },
      { amplitude: 0.12, decay: note.decay * 0.4, ratio: 2.57 },
    ],
  });

  mix(body, lowpass(woodClick(3), 2000), 0, 0.2);
  return lowpass(body, 3500);
}

/** A wooden knock on a metal rim: lower, with a faint ring. */
function knock(note: Note): Float64Array {
  const body = partials({
    attack: 0.0015,
    pitch: note.pitch ?? "D4",
    spectrum: [
      { amplitude: 1, decay: note.decay, ratio: 1 },
      { amplitude: 0.3, decay: note.decay * 0.5, ratio: 2.3 },
      { amplitude: 0.035, decay: note.decay * 1.8, ratio: 5.42 },
    ],
  });

  mix(body, woodClick(11), 0, 0.6);
  return lowpass(body, 4000);
}

/** A plucked string: each harmonic quieter and shorter than the one under it. */
function pluck(note: Note): Float64Array {
  const harmonics = Array.from({ length: 9 }, (_unused, index) => {
    const number = index + 1;

    return {
      amplitude: Math.sin((Math.PI * number) / 5.5) ** 2 / number,
      decay: note.decay / (1 + 0.4 * index),
      ratio: number,
    };
  });

  return lowpass(
    partials({
      attack: 0.0015,
      pitch: note.pitch ?? "E4",
      spectrum: harmonics,
      vibrato: note.vibrato,
    }),
    5000,
  );
}

/** A dry ceramic crack: four quick ticks of filtered noise and a small tock under them. */
function crack(note: Note): Float64Array {
  const out = new Float64Array(Math.ceil(0.06 * RATE));

  const ticks = [
    { at: 0, gain: 1 },
    { at: 0.006, gain: 0.55 },
    { at: 0.013, gain: 0.8 },
    { at: 0.024, gain: 0.3 },
  ];

  ticks.forEach((tick, index) => {
    const click = burst({
      center: 2000,
      decay: 0.0035,
      resonance: 1.3,
      seconds: 0.012,
      seed: 21 + index,
    });

    mix(out, click, Math.round(tick.at * RATE), tick.gain * 3);
  });

  const tock = partials({
    attack: 0.001,
    pitch: "F6",
    spectrum: [{ amplitude: 0.45, decay: note.decay, ratio: 1 }],
  });

  mix(out, tock, 0);
  return lowpass(lowpass(out, 5500), 7000);
}

/** The shield in pieces: a short hiss and glassy pings scattering and thinning out. */
function shards(note: Note): Float64Array {
  const out = new Float64Array(Math.ceil((note.decay + 0.25) * RATE));
  const random = noise(42);

  const hiss = burst({
    center: 3200,
    decay: note.decay * 0.35,
    resonance: 0.9,
    seconds: note.decay,
    seed: 5,
  });

  mix(out, hiss, 0, 0.9);

  for (let index = 0; index < 13; index += 1) {
    const spread = (index / 13) ** 1.6;
    const at = spread * note.decay + random() * 0.008;
    const pitch = 1800 + (random() + 1) * 800;
    const ping = new Float64Array(Math.ceil(0.14 * RATE));
    const decay = 0.06 + (random() + 1) * 0.03;

    for (let sample = 0; sample < ping.length; sample += 1) {
      const time = sample / RATE;

      ping[sample] =
        decayAt(decay, time) *
        fade(0.001, time) *
        (Math.sin(2 * Math.PI * pitch * time) + 0.18 * Math.sin(2 * Math.PI * pitch * 2 * time));
    }

    mix(out, ping, Math.round(at * RATE), 0.22 * (1 - 0.6 * spread));
  }

  return lowpass(lowpass(out, 6000), 8000);
}

function voice(note: Note): Float64Array {
  switch (note.voice) {
    case "bell":
      return bell(note);
    case "crack":
      return crack(note);
    case "knock":
      return knock(note);
    case "mallet":
      return mallet(note);
    case "pluck":
      return pluck(note);
    case "shards":
      return shards(note);
    case "tap":
      return tap(note);
    case "wood":
      return wood(note);
    default:
      throw new Error("Unknown voice");
  }
}

const COMBS = [557, 593, 641, 677];
const ALLPASSES = [223, 173];

/** A small, soft room: four damped combs into two allpasses. */
function room(dry: Float64Array, amount: number): Float64Array {
  if (amount === 0) {
    return dry;
  }

  const tail = Math.ceil(0.35 * RATE);
  const length = dry.length + tail;
  const wet = new Float64Array(length);

  for (const delay of COMBS) {
    const buffer = new Float64Array(delay);
    let damped = 0;

    for (let index = 0; index < length; index += 1) {
      const slot = index % delay;
      const delayed = buffer[slot] ?? 0;
      damped = delayed * 0.6 + damped * 0.4;
      buffer[slot] = (dry[index] ?? 0) + damped * 0.72;
      wet[index] = (wet[index] ?? 0) + delayed / COMBS.length;
    }
  }

  const diffused = ALLPASSES.reduce((input, delay) => {
    const buffer = new Float64Array(delay);
    const out = new Float64Array(length);

    for (let index = 0; index < length; index += 1) {
      const slot = index % delay;
      const delayed = buffer[slot] ?? 0;
      const value = input[index] ?? 0;
      buffer[slot] = value + delayed * 0.5;
      out[index] = delayed - value * 0.5;
    }

    return out;
  }, wet);

  const softened = lowpass(diffused, 5000);
  return softened.map((sample, index) => (dry[index] ?? 0) + sample * amount);
}

function blockDc(samples: Float64Array): Float64Array {
  const out = new Float64Array(samples.length);
  let previousIn = 0;
  let previousOut = 0;

  for (let index = 0; index < samples.length; index += 1) {
    const value = samples[index] ?? 0;
    previousOut = value - previousIn + 0.995 * previousOut;
    previousIn = value;
    out[index] = previousOut;
  }

  return out;
}

const WINDOW = Math.round(0.05 * RATE);

/** The loudest 50 ms, as RMS: how loud a short sound feels. */
export function loudness(samples: Float64Array): number {
  let loudest = 0;
  let sum = 0;

  for (let index = 0; index < samples.length; index += 1) {
    sum += (samples[index] ?? 0) ** 2;

    if (index >= WINDOW) {
      sum -= (samples[index - WINDOW] ?? 0) ** 2;
    }

    loudest = Math.max(loudest, Math.sqrt(Math.max(0, sum) / WINDOW));
  }

  return loudest;
}

export function peak(samples: Float64Array): number {
  return samples.reduce((loudest, sample) => Math.max(loudest, Math.abs(sample)), 0);
}

/** Today's right-answer chime, as main's oscillators played it: the loudness every sound is set against. */
export function referenceChime(): Float64Array {
  const notes = [659.25, 880];
  const noteSeconds = 0.12;
  const out = new Float64Array(Math.ceil((noteSeconds * (notes.length + 1) + 0.01) * RATE));

  notes.forEach((hz, which) => {
    const start = Math.round(which * noteSeconds * RATE);

    for (let index = 0; index < noteSeconds * 2 * RATE; index += 1) {
      const time = index / RATE;

      const gain =
        time < 0.03
          ? 0.0001 * Math.exp(Math.log(0.12 / 0.0001) * (time / 0.03))
          : 0.12 * Math.exp(Math.log(0.0001 / 0.12) * ((time - 0.03) / (noteSeconds * 2 - 0.03)));

      out[start + index] = (out[start + index] ?? 0) + gain * Math.sin(2 * Math.PI * hz * time);
    }
  });

  return out;
}

const CEILING = 10 ** (-6 / 20);
const SILENCE = 10 ** (-66 / 20);

/** Ends where it fades under hearing, with a short fade so it never clicks. */
function trim(samples: Float64Array): Float64Array {
  let end = samples.length;

  while (end > 0 && Math.abs(samples[end - 1] ?? 0) < SILENCE) {
    end -= 1;
  }

  const out = samples.slice(0, end);
  const fadeLength = Math.min(out.length, Math.round(0.02 * RATE));

  for (let index = 0; index < fadeLength; index += 1) {
    const position = out.length - fadeLength + index;
    out[position] = (out[position] ?? 0) * (1 - index / fadeLength);
  }

  return out;
}

export function renderSound(name: SoundName): Float64Array {
  const sound: Sound = SOUNDS[name];
  const parts = sound.notes.map((note) => ({ note, samples: voice(note) }));

  const length = Math.max(
    ...parts.map(({ note, samples }) => Math.round(note.at * RATE) + samples.length),
  );

  const dry = new Float64Array(length);

  for (const { note, samples } of parts) {
    mix(dry, samples, Math.round(note.at * RATE), note.gain ?? 1);
  }

  const shaped = blockDc(lowpass(room(dry, sound.room), 9000));
  const target = loudness(referenceChime()) * 10 ** (sound.level / 20);
  const gain = Math.min(target / loudness(shaped), CEILING / peak(shaped));

  return trim(shaped.map((sample) => sample * gain));
}

export function toWav(samples: Float64Array): Buffer {
  const data = Buffer.alloc(samples.length * 2);

  samples.forEach((sample, index) => {
    data.writeInt16LE(Math.round(Math.max(-1, Math.min(1, sample)) * 32_767), index * 2);
  });

  const header = Buffer.alloc(44);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(36 + data.length, 4);
  header.write("WAVE", 8, "ascii");
  header.write("fmt ", 12, "ascii");
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(RATE, 24);
  header.writeUInt32LE(RATE * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36, "ascii");
  header.writeUInt32LE(data.length, 40);

  return Buffer.concat([header, data]);
}
