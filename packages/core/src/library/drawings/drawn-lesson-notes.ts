import "server-only";
import { getScreenCharacterTarget } from "@zoonk/ai/tasks/_utils/screen-length";
import { getReadingShare } from "@zoonk/ai/tasks/_utils/stage";
import { type ContentStage } from "@zoonk/db/enums";
import { findLongSentences } from "../quality/_utils/reading-level";
import {
  type DrawingState,
  type RecordedDrawing,
  type RecordedPlace,
  placeAt,
} from "./program/record-drawing";

/**
 * The room each text has on a phone, in English letters. A text past it is sent back to be said in
 * fewer words, and one that stays long goes out as it is: every screen lays it out.
 */
const ROOM = {
  about: 110,
  after: 195,
  answer: 40,
  ask: 80,
  case: 175,
  does: 62,
  explanation: 150,
  fact: 215,
  idea: 110,
  label: 28,
  line: 185,
  mapLine: 54,
  name: 34,
  opening: 270,
  place: 22,
  press: 19,
  situation: 46,
  situationAsk: 62,
  title: 48,
  tryText: 100,
  uses: 210,
  what: 80,
  why: 170,
  word: 30,
} as const;

/** From here on a text is read, and a younger reader takes less of it. Below it's a name or a button. */
const PROSE = 100;

const ENGLISH = getScreenCharacterTarget("en");

export type Note = (where: string, what: string) => void;

export function short(value: unknown): string {
  return JSON.stringify(value).replaceAll('"', "");
}

export type DrawnLessonProblems = {
  /** It can't be played like this. */
  broken: string[];
  /** It plays, and it would be better without it. */
  weak: string[];
};

/** Whether a repair left a lesson nearer to playing whole, or as near with no more to improve. */
export function isNearerWhole(next: DrawnLessonProblems, now: DrawnLessonProblems): boolean {
  const count = ({ broken, weak }: DrawnLessonProblems) => broken.length + weak.length;

  return next.broken.length === now.broken.length
    ? count(next) <= count(now)
    : next.broken.length < now.broken.length;
}

export function createNotes({
  language,
  stage = null,
}: {
  language: string;
  /** The age it's written for. Null for teens and adults. */
  stage?: ContentStage | null;
}) {
  const broken: string[] = [];
  const weak: string[] = [];
  const scale = getScreenCharacterTarget(language) / ENGLISH;

  const hint: Note = (where, what) => {
    weak.push(`${where}: ${what}`);
  };

  return {
    fits: (where: string, text: string, room: keyof typeof ROOM) => {
      const share = ROOM[room] >= PROSE ? getReadingShare(stage) : 1;
      const most = Math.floor(ROOM[room] * scale * share);

      if (text.length > most) {
        hint(where, `${String(text.length)} characters, ${String(most)} at most`);
      }

      if (stage) {
        for (const sentence of findLongSentences({ language, stage, text })) {
          hint(where, `too long a sentence for this reader, split it in two: “${sentence}”`);
        }
      }
    },
    hint,
    note: (where: string, what: string) => {
      broken.push(`${where}: ${what}`);
    },
    problems: { broken, weak },
  };
}

export type Notes = ReturnType<typeof createNotes>;

export function checkState(
  { drawing, notes, where }: { drawing: RecordedDrawing; notes: Notes; where: string },
  state: DrawingState,
): RecordedPlace | undefined {
  for (const field of Object.keys(state)) {
    if (!(field in drawing.start)) {
      notes.note(where, `the drawing has no field “${field}”`);
    }
  }

  const place = placeAt(drawing, state);

  if (!place) {
    notes.note(where, `${short(state)} isn't a place of the drawing`);
  }

  return place;
}
