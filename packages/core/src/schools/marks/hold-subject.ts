import "server-only";
import { type Filter, type TermResult, foundRow, matching, sameAs, sql, tables } from "@zoonk/db";
import { refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type YearRules } from "../places/year-schema";
import { toJson } from "../work/to-json";
import { type TermPlace } from "./book-term";
import { type MarkBook, readMarkBook } from "./read-mark-book";
import { findCurrentTerm } from "./term-days";

/**
 * A subject's marks, held until the change is saved: two people writing in the same column, and someone
 * closing the term meanwhile, take turns. A student who changed class brings marks into the other one's
 * result, so the same subject is held in every class these students had this year.
 *
 * What's held goes in one order everywhere, so no two changes wait for each other: a person, their years, the
 * test or the work, the subjects, and then the classes, each kind by its id.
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
  await given.db.execute(sql`
    SELECT id FROM class_subjects WHERE id = ${classSubjectId}::uuid OR id IN (
      SELECT other.id
      FROM class_subjects own
        JOIN school_classes own_class ON own_class.id = own.class_id
        JOIN enrollments here ON here.class_id = own.class_id
        JOIN enrollments place ON place.person_id = here.person_id
        JOIN school_classes class ON class.id = place.class_id AND class.year_id = own_class.year_id
        JOIN class_subjects other ON other.class_id = class.id AND other.subject_key = own.subject_key
      WHERE own.id = ${classSubjectId}::uuid
    )
    ORDER BY id FOR UPDATE`);

  const read = () =>
    readMarkBook({ ...given, classId: classId ?? "", classSubjectIds: [classSubjectId] });

  const book = await read();
  const [subject] = book.subjects;
  return subject ? { book, read, subjectKey: subject.key } : refuse("notFound");
}

export function findTerm({ rules }: MarkBook, termKey: string): YearRules["terms"][number] {
  return rules.terms.find(({ key }) => key === termKey) ?? refuse("notFound");
}

/**
 * Whether this class closed a term, for anybody. Closed is each student's: one who came after it was closed
 * is still open, and one who brought a closed term from another class says nothing about this one.
 */
export function isTermClosed({ book, ...place }: TermPlace & { book: MarkBook }): boolean {
  return book.students.some(({ personId }) => {
    const { closedAt, isOurs } = book.termOf(personId, place);
    return isOurs && closedAt !== null;
  });
}

/**
 * The term a teacher has to finish: the last one that's over and this class didn't close yet, and otherwise the
 * one today is in.
 */
export function findTermToFinish({
  book,
  subjectKey,
}: Pick<TermPlace, "subjectKey"> & { book: MarkBook }): YearRules["terms"][number] | null {
  const { rules, students, today } = book;

  const isWaiting = (termKey: string) =>
    !isTermClosed({ book, subjectKey, termKey }) &&
    students.some(({ hasLeft, personId }) => {
      const { isOurs, where } = book.termOf(personId, { subjectKey, termKey });
      return !hasLeft && isOurs && where === "here";
    });

  return (
    rules.terms.findLast(({ ends, key }) => ends < today && isWaiting(key)) ??
    findCurrentTerm({ terms: rules.terms, today })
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
  await db
    .insert(tables.termResults)
    .values({ ...place, classId })
    .onConflictDoNothing();

  const { classSubjectId, enrollmentId, termKey } = place;

  const where = {
    classSubjectId: sameAs(classSubjectId),
    enrollmentId,
    termKey: sameAs(termKey),
  } satisfies Filter<"termResults">;

  const { calculated, decided, ...rest } = data;

  await db
    .update(tables.termResults)
    .set({
      ...rest,
      ...(calculated && { calculated: toJson(calculated) }),
      ...(decided && { decided: toJson(decided) }),
      // A row that's only made has nothing else to change, which `set` refuses.
      updatedAt: new Date(),
    })
    .where(matching.termResults(where));

  const { id } = foundRow(await db.query.termResults.findFirst({ columns: { id: true }, where }));
  return id;
}
