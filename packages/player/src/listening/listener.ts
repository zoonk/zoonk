import { type ChordCheck } from "./check-chord";
import { type AskedChord, createChordTracker } from "./chord-tracker";
import { type InputLevel, createLevelMeter } from "./level-meter";
import { FRAME, LEVEL, PITCH } from "./listening-constants";
import { type HeardNote, createNoteTracker } from "./note-tracker";
import { createOnsetDetector } from "./onset-detector";
import { createPitchDetector } from "./pitch-detector";

export type ListenTarget =
  | ({ kind: "chord" } & AskedChord)
  | { kind: "note"; midi: number }
  /** Only when each sound starts: claps, taps, drums, strums. */
  | { kind: "rhythm" };

/** `at` and `heardAt` count seconds of microphone input, so they don't drift with the page's clock. */
export type ListenerEvent =
  | ({ at: number; heardAt: number; kind: "chord" } & ChordCheck)
  | ({ at: number; heardAt: number; kind: "note" } & HeardNote)
  | { at: number; kind: "start" };

export type Listener = ReturnType<typeof createListener>;

export function createListener({ sampleRate }: { sampleRate: number }) {
  const readLevel = createLevelMeter(sampleRate);
  const findOnset = createOnsetDetector(sampleRate);
  const readPitch = createPitchDetector(sampleRate);
  const chords = createChordTracker(sampleRate);
  const notes = createNoteTracker();
  const history = new Float64Array(FRAME.history);
  const pending = new Float64Array(FRAME.hop);
  let filled = 0;
  let heard = 0;
  let isPaused = false;
  let lastStart = 0;
  let level: InputLevel = { db: LEVEL.silenceDb, isClipped: false, isPlaying: false, riseDb: 0 };
  let target: ListenTarget | null = null;

  const latest = (count: number) => history.subarray(history.length - count);

  function reset() {
    chords.reset();
    notes.reset();
  }

  function readNote(now: number): ListenerEvent[] {
    const isReading = (heard / FRAME.hop) % PITCH.hopsPerReading === 0;

    if (!isReading || target?.kind === "chord" || target?.kind === "rhythm") {
      return [];
    }

    const pitch = level.isPlaying ? readPitch(latest(FRAME.pitchWindow)) : null;
    const asked = target?.kind === "note" && !isPaused ? target.midi : null;
    const note = notes.read({ asked, db: level.db, pitch });
    return note ? [{ ...note, at: lastStart, heardAt: now, kind: "note" }] : [];
  }

  function readChord(now: number, startedAt: number | null): ListenerEvent[] {
    if (target?.kind !== "chord") {
      return [];
    }

    const moment = { latest, now };

    const chord =
      startedAt === null
        ? chords.hop(moment)
        : chords.attack({ ...moment, asked: target, at: startedAt });

    return chord ? [{ ...chord, heardAt: now, kind: "chord" }] : [];
  }

  function readHop(): ListenerEvent[] {
    history.copyWithin(0, FRAME.hop);
    history.set(pending, history.length - FRAME.hop);
    heard += FRAME.hop;
    level = readLevel(pending);

    const now = heard / sampleRate;

    const isStart = findOnset({ isPlaying: level.isPlaying, window: latest(FRAME.onsetWindow) });

    if (isPaused) {
      return readNote(now);
    }

    // The same chord strummed again over its own ring gets little louder.
    const isStrum =
      level.riseDb >= LEVEL.strikeRiseDb || (target?.kind === "chord" && target.inTime === true);

    const at = now - (FRAME.hop + FRAME.onsetWindow / 2) / sampleRate;

    if (isStart) {
      lastStart = at;
      notes.attack();
    }

    return [
      ...(isStart ? [{ at, kind: "start" as const }] : []),
      ...readNote(now),
      ...readChord(now, isStart && isStrum ? at : null),
    ];
  }

  return {
    /** Stops judging while the app itself makes a sound. */
    pause() {
      isPaused = true;
      reset();
    },

    /** Takes samples from -1 to 1, in chunks of any size. */
    push(samples: Float32Array): ListenerEvent[] {
      const events: ListenerEvent[] = [];

      for (const sample of samples) {
        pending[filled] = sample;
        filled += 1;

        if (filled === FRAME.hop) {
          filled = 0;
          events.push(...readHop());
        }
      }

      return events;
    },

    /** What sounds now, for a tuner or a meter. `midi` has decimals: 69.1 is A4, 10 cents high. */
    reading: () => ({ level, midi: notes.steadyPitch(), seconds: heard / sampleRate }),

    /** Judges only what starts from here on; a note still ringing doesn't count. */
    resume() {
      isPaused = false;
      reset();
    },

    /** Drops what still sounds, except in time, where a strum is judged by the chord asked when it began. */
    setTarget(next: ListenTarget | null) {
      const keepsStrum = target?.kind === "chord" && next?.kind === "chord" && next.inTime;
      target = next;

      if (!keepsStrum) {
        reset();
      }
    },
  };
}
