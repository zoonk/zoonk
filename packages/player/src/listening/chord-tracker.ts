import { type ChordCheck, checkChord } from "./check-chord";
import { CHORD, FRAME, SEMITONES } from "./listening-constants";
import { createNoteSpectrum } from "./note-spectrum";
import { soundingNotes } from "./sounding-notes";

type Moment = { latest: (count: number) => Float64Array; now: number };

type Strum = { at: number; isDone: boolean; lastString: number; readings: number[][] };

function average(readings: readonly number[][]): number[] {
  return Array.from({ length: SEMITONES }, (_, note) => {
    const sum = readings.reduce((total, reading) => total + (reading[note] ?? 0), 0);
    return sum / readings.length;
  });
}

export type HeardChord = ChordCheck & { at: number };

/** Judges one strum at a time, once a slow strum's last string has had time to ring. */
export function createChordTracker(sampleRate: number) {
  const readSpectrum = createNoteSpectrum(sampleRate);
  let strum: Strum | null = null;
  let hops = 0;

  function read({ latest, now, strummed }: Moment & { strummed: Strum }) {
    const length = Math.floor((now - strummed.at - CHORD.skipSeconds) * sampleRate);
    const { bins } = readSpectrum(latest(Math.min(FRAME.spectrumWindow, length)));
    strummed.readings.push(soundingNotes(bins));
  }

  function judge(strummed: Strum, asked: readonly number[]): HeardChord | null {
    const check = checkChord({ asked, notes: average(strummed.readings) });
    strummed.isDone = true;
    return check.sounding.length < CHORD.minSounding ? null : { ...check, at: strummed.at };
  }

  /** The next strum came early: enough was heard to say yes, not to say no. */
  function cutShort({ asked, ...moment }: Moment & { asked: readonly number[] }) {
    if (!strum || strum.isDone || moment.now - strum.lastString < CHORD.shortestSeconds) {
      return null;
    }

    read({ ...moment, strummed: strum });
    const heard = judge(strum, asked);
    return heard?.isRight ? heard : null;
  }

  return {
    attack({ at, ...moment }: Moment & { asked: readonly number[]; at: number }) {
      if (strum && !strum.isDone && at - strum.lastString < CHORD.strumGapSeconds) {
        strum.lastString = at;
        strum.readings = [];
        return null;
      }

      const heard = cutShort(moment);
      strum = { at, isDone: false, lastString: at, readings: [] };
      return heard;
    },

    hop({ asked, ...moment }: Moment & { asked: readonly number[] }): HeardChord | null {
      hops += 1;

      if (!strum || strum.isDone || hops % CHORD.hopsPerReading !== 0) {
        return null;
      }

      const since = moment.now - strum.lastString;

      if (since < CHORD.firstReadingSeconds) {
        return null;
      }

      read({ ...moment, strummed: strum });
      return since < CHORD.decideSeconds ? null : judge(strum, asked);
    },

    reset() {
      strum = null;
    },
  };
}
