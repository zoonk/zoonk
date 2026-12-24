import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { readPaperFacts } from "./paper-facts";
import { readMarkBook } from "./read-mark-book";

/** What the school prints: every closed term, for everyone who was in the class. */
export async function readClassPapers({
  classId,
  db,
  now,
  school,
}: {
  classId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}) {
  const book = await readMarkBook({ classId, db, now, school });

  const facts = await readPaperFacts({
    book,
    db,
    isShown: ({ closedAt }) => closedAt !== null,
    school,
  });

  return { book, facts };
}
