import { type SchoolYearState } from "@zoonk/db";
import { type AdultLanguages } from "../../library/courses/load-language-path";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type Place } from "../places/find-place";
import { type ImportedLanguage } from "./duolingo";
import { type UnderstoodList } from "./understand-list";

/** The ids of every row the import made, which is what undoing it takes back. */
export type MadeRows = {
  classes: string[];
  contacts: string[];
  enrollments: string[];
  guardians: string[];
  people: string[];
  roles: string[];
  studentEmails: string[];
  subjects: string[];
};

export type Saving = {
  /** The areas whoever brings the list may change. What they may not is left out of what is saved. */
  can: { contacts: boolean; custody: boolean; roles: boolean };
  db: SchoolsDb;
  duolingo?: {
    classes: ImportedLanguage[];
    languages: Record<string, string>;
    loaded: AdultLanguages;
    now: Date;
  };
  keepsRecords: boolean;
  list: UnderstoodList;
  now: Date;
  place: Place;
  school: SchoolFacts;
  schoolId: string;
  today: Date;
  /** Held until the list is saved, and never a closed one. */
  year: { endsOn: Date; id: string; startsOn: Date; state: SchoolYearState };
};

export type SavedClasses = {
  idOf: Map<string, string>;
  made: { id: string; key: string }[];
  /** The subjects its grade gives each class it made. */
  subjects: string[];
};

export type Ids = ReadonlyMap<string, string>;

/** The rows of this import among those there: one that skipped a duplicate didn't make it. */
export function pickMade(
  made: readonly { id: string }[],
  saved: readonly { id: string }[],
): string[] {
  const mine = new Set<string>(made.map(({ id }) => id));
  return saved.map(({ id }) => id).filter((id) => mine.has(id));
}
