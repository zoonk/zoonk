import { CENTS, NOTE, PITCH, SEMITONES } from "./listening-constants";
import { type Pitch } from "./pitch-detector";

export type NoteMatch = "octave" | "other" | "right";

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

/**
 * Follows one steady pitch at a time. A note counts only after a fresh start: an attack, a silence
 * or a move to another pitch, so a note still ringing from before is never judged.
 */
export function createNoteTracker() {
  let steady: number[] = [];
  let gap = 0;
  let isFresh = false;
  let isJudged = false;

  function startNote() {
    steady = [];
    isFresh = true;
    isJudged = false;
  }

  function follow(midi: number) {
    if (steady.length > 0 && Math.abs(midi - median(steady)) > NOTE.steadyWithin) {
      startNote();
    }

    steady.push(midi);
  }

  return {
    attack: startNote,

    read({ asked, pitch }: { asked: number | null; pitch: Pitch | null }): HeardNote | null {
      if (!pitch || pitch.clarity < PITCH.minClarity) {
        gap += 1;

        if (gap >= NOTE.gapReadings) {
          startNote();
        }

        return null;
      }

      gap = 0;
      follow(pitch.midi);

      if (asked === null || !isFresh || isJudged || steady.length < NOTE.rightReadings) {
        return null;
      }

      const heard = heardNote(median(steady), asked);

      if (heard.match !== "right" && steady.length < NOTE.otherReadings) {
        return null;
      }

      isJudged = true;
      return heard;
    },

    /** Forgets what sounds now, so only what starts from here counts. */
    reset() {
      steady = [];
      gap = 0;
      isFresh = false;
      isJudged = false;
    },

    /** The pitch once it holds still, for a tuner; null while it moves or stops. */
    steadyPitch: () => (steady.length < NOTE.rightReadings ? null : median(steady)),
  };
}
