import "server-only";
import { type TermResult } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type YearRules } from "../places/year-schema";
import { toJson } from "../work/to-json";
import { type MarkBook, readMarkBook } from "./read-mark-book";

/**
 * A subject's marks, held until the change is saved: two people writing in the same column, and someone
 * closing the term meanwhile, take turns.
 */
export async function holdSubject({
  classId,
  classSubjectId,
  ...given
}: {
  classId: string | null;
  classSubjectId: string;
  db: SchoolsDb;
  now: Date;
  school: SchoolFacts;
}): Promise<{ book: MarkBook; read: () => Promise<MarkBook>; subjectKey: string }> {
  await given.db
    .$queryRaw`SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid FOR UPDATE`;

  const read = () =>
    readMarkBook({ ...given, classId: classId ?? "", classSubjectIds: [classSubjectId] });

  const book = await read();
  const [subject] = book.subjects;
  return subject ? { book, read, subjectKey: subject.key } : refuse("notFound");
}

export function findTerm({ rules }: MarkBook, termKey: string): YearRules["terms"][number] {
  return rules.terms.find(({ key }) => key === termKey) ?? refuse("notFound");
}

export function isTermClosed({
  book,
  subjectKey,
  termKey,
}: {
  book: MarkBook;
  subjectKey: string;
  termKey: string;
}): boolean {
  // Who came from another class may bring a term that was closed there, so only this class's own rows count.
  return book.students.some(
    ({ enrollmentId }) => book.savedOf({ enrollmentId, subjectKey, termKey })?.closedAt,
  );
}

type Place = { classSubjectId: string | null; enrollmentId: string; termKey: string | null };

/** Makes the row that keeps something of a student's term, or changes the one that's there. */
export async function saveResult(
  db: SchoolsDb,
  {
    classId,
    data,
    place,
  }: {
    classId: string;
    data: Partial<Pick<TermResult, "closedAt" | "comment" | "commentDraft" | "present" | "why">> & {
      calculated?: object;
      decided?: object;
    };
    place: Place;
  },
): Promise<string> {
  await db.termResult.createMany({ data: { ...place, classId }, skipDuplicates: true });

  const { calculated, decided, ...rest } = data;

  await db.termResult.updateMany({
    data: {
      ...rest,
      ...(calculated && { calculated: toJson(calculated) }),
      ...(decided && { decided: toJson(decided) }),
    },
    where: place,
  });

  const { id } = await db.termResult.findFirstOrThrow({ select: { id: true }, where: place });
  return id;
}
