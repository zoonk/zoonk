import { VOICE_RATE } from "@zoonk/core/schools/reading/piece-of-voice";
import { MS_PER_SECOND } from "@zoonk/utils/date";

const WINDOW_MS = 50;
const WINDOW = (VOICE_RATE * WINDOW_MS) / MS_PER_SECOND;
/** A pause this long is between words, whoever reads. */
const PAUSE_MS = 250;
const SHORTEST_MS = 2000;
/** With no pause by now, it's cut where the voice was lowest. */
const LONGEST_MS = 9000;
const PAUSE = PAUSE_MS / WINDOW_MS;
const SHORTEST = SHORTEST_MS / WINDOW_MS;
const LONGEST = LONGEST_MS / WINDOW_MS;
/** Against the loudest moment so far, so a whisper has pauses too. */
const QUIET_SHARE = 0.18;

function measure(samples: Float32Array): number {
  return Math.sqrt(samples.reduce((sum, one) => sum + one * one, 0) / samples.length);
}

function findLowest(levels: readonly number[]): number {
  const from = Math.floor(levels.length / 2);
  const late = levels.slice(from);
  return from + late.indexOf(Math.min(...late));
}

/** Any microphone's samples at the one rate we send, each the mean of the ones it stands for. */
export function toVoiceRate(samples: Float32Array, rate: number): Float32Array {
  if (rate === VOICE_RATE) {
    return samples;
  }

  const step = rate / VOICE_RATE;

  return Float32Array.from({ length: Math.floor(samples.length / step) }, (_, index) => {
    const from = Math.floor(index * step);
    const part = samples.subarray(from, Math.max(from + 1, Math.floor((index + 1) * step)));
    return part.reduce((sum, one) => sum + one, 0) / part.length;
  });
}

/**
 * Cuts a voice into pieces at its pauses, so no word is split and each is heard a moment after it's said. A
 * piece leaves here once and isn't kept.
 */
export function createVoiceCutter(onPiece: (samples: Float32Array) => void) {
  let waiting = new Float32Array();
  let windows: Float32Array[] = [];
  let levels: number[] = [];
  let loudest = 0;

  const cut = (count: number) => {
    const piece = windows.slice(0, count);
    windows = windows.slice(count);
    levels = levels.slice(count);
    const samples = new Float32Array(piece.length * WINDOW);
    piece.forEach((one, index) => samples.set(one, index * WINDOW));
    onPiece(samples);
  };

  const addWindow = (samples: Float32Array) => {
    const level = measure(samples);
    windows.push(samples);
    levels.push(level);
    loudest = Math.max(loudest, level);

    const isPause =
      levels.length >= SHORTEST && levels.slice(-PAUSE).every((one) => one < loudest * QUIET_SHARE);

    if (isPause) {
      cut(windows.length);
    } else if (windows.length >= LONGEST) {
      cut(findLowest(levels) + 1);
    }
  };

  return {
    add: (samples: Float32Array) => {
      const all = new Float32Array(waiting.length + samples.length);
      all.set(waiting);
      all.set(samples, waiting.length);
      const count = Math.floor(all.length / WINDOW);

      for (let index = 0; index < count; index += 1) {
        addWindow(all.slice(index * WINDOW, (index + 1) * WINDOW));
      }

      waiting = all.slice(count * WINDOW);
    },
    /** What's left when they stop. */
    end: () => {
      if (windows.length > 0) {
        cut(windows.length);
      }

      waiting = new Float32Array();
    },
    /** How loud it is now, from 0 to 1. */
    readLevel: () => levels.at(-1) ?? 0,
  };
}
