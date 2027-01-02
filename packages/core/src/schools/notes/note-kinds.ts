import { isForGrownUps } from "../places/grown-ups";
import { type SchoolSettings } from "../schools/school-settings";

/** What a school starts with: what a student did, good things first, then what to know about them. The screens name these in each language. */
const READY_NOTE_KINDS = [
  { isSerious: false, key: "helped" },
  { isSerious: false, key: "workedHard" },
  { isSerious: false, key: "onThePhone" },
  { isSerious: true, key: "hurtSomeone" },
  { isSerious: false, key: "leftTheRoom" },
  { isSerious: false, key: "talkedWithFamily" },
  { isSerious: false, key: "goodToKnow" },
] as const;

export type NoteKind = {
  /** Also told to the person the school named. */
  isSerious: boolean;
  key: string;
  /** The school's own words. Null for one of ours. */
  name: string | null;
};

/** A school's own list replaces ours whole. Nobody at a university talks with a student's family. */
export function listNoteKinds({
  noteKinds,
  place,
}: Pick<SchoolSettings, "noteKinds" | "place">): NoteKind[] {
  return noteKinds.length > 0
    ? noteKinds.map(({ isSerious, key, name = null }) => ({ isSerious, key, name }))
    : READY_NOTE_KINDS.filter(({ key }) => key !== "talkedWithFamily" || !isForGrownUps(place)).map(
        (kind) => ({ ...kind, name: null }),
      );
}

export function isReadyNoteKind(key: string): boolean {
  return READY_NOTE_KINDS.some((kind) => kind.key === key);
}
