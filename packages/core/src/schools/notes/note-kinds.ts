import { type SchoolSettings } from "../schools/school-settings";

/** What a school starts with, good things first. The screens name these in each language. */
export const READY_NOTE_KINDS = [
  { isSerious: false, key: "helped" },
  { isSerious: false, key: "workedHard" },
  { isSerious: false, key: "onThePhone" },
  { isSerious: true, key: "hurtSomeone" },
  { isSerious: false, key: "leftTheRoom" },
] as const;

export type NoteKind = {
  /** Also told to the person the school named. */
  isSerious: boolean;
  key: string;
  /** The school's own words. Null for one of ours. */
  name: string | null;
};

/** A school's own list replaces ours whole. */
export function listNoteKinds({ noteKinds }: Pick<SchoolSettings, "noteKinds">): NoteKind[] {
  return noteKinds.length > 0
    ? noteKinds.map(({ isSerious, key, name = null }) => ({ isSerious, key, name }))
    : READY_NOTE_KINDS.map((kind) => ({ ...kind, name: null }));
}
