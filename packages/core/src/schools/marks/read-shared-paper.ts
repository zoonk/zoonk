import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type BookTerm } from "./book-term";
import { type PaperFacts, readPaperFacts } from "./paper-facts";
import { type MarkBook } from "./read-mark-book";

type SharedYet = Pick<BookTerm, "familySeesAt" | "studentSeesAt">;
type IsShown = (row: SharedYet) => boolean;

/** Whether a term, or a year, reached them by now. The student's hour comes first. */
export function isSharedWith({
  audience,
  now,
}: {
  audience: "family" | "student";
  now: Date;
}): IsShown {
  return ({ familySeesAt, studentSeesAt }) => {
    const at = audience === "family" ? familySeesAt : studentSeesAt;
    return at !== null && at <= now;
  };
}

/** One student's official paper with what was shared alone, the year included once its own hour came. */
export function readSharedPaper({
  book,
  db,
  isShown,
  personId,
  school,
}: {
  book: MarkBook;
  db: SchoolsDb;
  isShown: IsShown;
  personId: string;
  school: SchoolFacts;
}): Promise<PaperFacts> {
  return readPaperFacts({
    book,
    db,
    isShown,
    isYearShown: (year) => year !== null && isShown(year),
    personIds: [personId],
    school,
  });
}
