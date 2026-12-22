import { CENTS, LEVEL, NOTE, PITCH, SEMITONES } from "./listening-constants";
import { type Pitch } from "./pitch-detector";

type NoteMatch = "octave" | "other" | "right";

export type HeardNote = {
  /** From the asked note when it was right, from the nearest note otherwise. */
  cents: number;
  match: NoteMatch;
  midi: number;
};

function median(values: readonly number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

function matchOf(midi: number, asked: number): NoteMatch {
  const distance = Math.abs(midi - asked);

  if (distance <= NOTE.rightWithin) {
    return "right";
  }

  const fromOctave = Math.abs(distance - Math.round(distance / SEMITONES) * SEMITONES);
  return fromOctave <= NOTE.rightWithin ? "octave" : "other";
}

function heardNote(midi: number, asked: number): HeardNote {
  const match = matchOf(midi, asked);
  const nearest = match === "right" ? asked : Math.round(midi);
  return { cents: Math.round((midi - nearest) * CENTS), match, midi: nearest };
}

/** `rise` is how far it climbed back from its quietest since it was heard. */
type Ringing = { midi: number; quietest: number; rise: number };

/**
 * Follows one steady pitch at a time and judges it once. A note already heard counts again only when
 * it's struck again, louder than it had faded to, so one still ringing is never a new answer.
 */
export function createNoteTracker() {
  let steady: number[] = [];
  let gap = 0;
  let loudness: number = LEVEL.silenceDb;
  let ringing: Ringing | null = null;
  let isJudged = false;

  function startNote() {
    steady = [];
    isJudged = false;
  }

  function hearLoudness(db: number) {
    loudness += (db - loudness) * NOTE.loudnessShare;

    if (ringing) {
      ringing.quietest = Math.min(ringing.quietest, loudness);
      ringing.rise = Math.max(ringing.rise, loudness - ringing.quietest);
    }
  }

  function follow(midi: number) {
    if (steady.length > 0 && Math.abs(midi - median(steady)) > NOTE.steadyWithin) {
      startNote();
    }

    steady.push(midi);
  }

  function isStillRinging(midi: number): boolean {
    return (
      ringing !== null &&
      Math.abs(ringing.midi - midi) <= NOTE.steadyWithin &&
      ringing.rise < LEVEL.strikeRiseDb
    );
  }

  function keepRinging() {
    if (steady.length > 0) {
      ringing = { midi: median(steady), quietest: loudness, rise: 0 };
    }
  }

  return {
    attack: startNote,

    read({
      asked,
      db,
      pitch,
    }: {
      asked: number | null;
      db: number;
      pitch: Pitch | null;
    }): HeardNote | null {
      hearLoudness(db);

      if (!pitch || pitch.clarity < PITCH.minClarity) {
        gap += 1;

        if (gap >= NOTE.gapReadings) {
          startNote();
        }

        return null;
      }

      gap = 0;
      follow(pitch.midi);

      if (asked === null || isJudged || steady.length < NOTE.rightReadings) {
        return null;
      }

      const midi = median(steady);
      const heard = heardNote(midi, asked);

      if (heard.match !== "right" && steady.length < NOTE.otherReadings) {
        return null;
      }

      if (isStillRinging(midi)) {
        return null;
      }

      isJudged = true;
      keepRinging();
      return heard;
    },

    /** What sounds now belongs to the question before. */
    reset() {
      keepRinging();
      startNote();
    },

    /** The pitch once it holds still, for a tuner; null while it moves or stops. */
    steadyPitch: () => (steady.length < NOTE.rightReadings ? null : median(steady)),
  };
}
