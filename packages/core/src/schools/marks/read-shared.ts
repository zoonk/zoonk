import "server-only";
import { type Enrollment } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { getFamilyTime } from "./plan-sharing";
import { type MarkBook, readMarkBook } from "./read-mark-book";
import { isSharedWith, readSharedPaper } from "./read-shared-paper";
import { readWorkSays } from "./read-work-says";

type Asked = {
  audience: "family" | "student";
  db: SchoolsDb;
  now: Date;
  /** The class they're in now, or were in last that year. */
  place: Pick<Enrollment, "classId" | "id" | "personId">;
  school: SchoolFacts;
};

/**
 * Tests whose results are out, the newest first, in every class they were in this year: whoever moved keeps
 * what they were shown. The student's hour comes before the family's.
 */
async function readTests({ audience, book, db, now, place }: Asked & { book: MarkBook }) {
  const places = book.placesOf(place.personId);

  const asked = await db.query.assignments.findMany({
    orderBy: { resultsAt: "desc" },
    where: {
      classId: { in: places.map(({ classId }) => classId) },
      kind: "test",
      resultsAt: { lte: now },
    },
    with: { classSubject: { columns: { subjectKey: true } } },
  });

  const work = await readWorkSays({ asked, db, now });

  return asked
    .filter(
      ({ resultsAt }) => resultsAt && (audience === "student" || getFamilyTime(resultsAt) <= now),
    )
    .flatMap((one) => {
      const says = places
        .map(({ id }) => work.says(id, one))
        .findLast((own) => own?.is === "scored");

      return says?.is === "scored"
        ? [
            {
              assignmentId: one.id,
              outOf: says.outOf,
              points: says.points,
              subjectKey: one.classSubject.subjectKey,
              title: one.title ?? "",
            },
          ]
        : [];
    });
}

/**
 * Everything of one student's marks that reached them, or their family, by now: only what a teacher shared, once
 * its hour came. Null before anything was. A page and a family's download both read it here.
 */
export async function readShared(asked: Asked) {
  const { audience, db, now, place, school } = asked;
  const { classId, personId } = place;
  const book = await readMarkBook({ classId, db, now, school });
  const isShown = isSharedWith({ audience, now });

  const terms = book.rules.terms
    .map(({ key, name }) => ({
      key,
      name,
      subjects: book.subjects.flatMap((subject) => {
        const term = book.termOf(personId, { subjectKey: subject.key, termKey: key });

        return isShown(term)
          ? [
              {
                comment: term.comment,
                gradeKey: term.gradeKey,
                id: subject.id,
                key: subject.key,
                name: subject.name,
                parts: term.parts.map(({ assignmentId, cell, columnId, kind, title, weight }) => ({
                  assignmentId,
                  cell,
                  id: columnId,
                  kind,
                  title,
                  weight,
                })),
                value: term.value,
              },
            ]
          : [];
      }),
    }))
    .filter(({ subjects }) => subjects.length > 0)
    .toReversed();

  const tests = await readTests({ ...asked, book });

  if (terms.length === 0 && tests.length === 0) {
    return null;
  }

  return {
    paper: await readSharedPaper({ book, db, isShown, personId, school }),
    stages: book.rules.stages,
    student: book.students.find((one) => one.personId === personId) ?? null,
    subjects: book.subjects,
    terms,
    tests,
  };
}

export type Shared = NonNullable<Awaited<ReturnType<typeof readShared>>>;
