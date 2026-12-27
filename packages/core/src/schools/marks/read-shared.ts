import "server-only";
import { type Enrollment } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type Localized } from "../places/place-schema";
import { scoreSkills } from "../tests/score-skills";
import { readAssignmentContent } from "../work/assignment-content";
import { getFamilyTime } from "./plan-sharing";
import { type MarkBook, readMarkBook } from "./read-mark-book";
import { isSharedWith, readSharedPaper } from "./read-shared-paper";
import { readWorkSays } from "./read-work-says";

type Place = Pick<Enrollment, "classId" | "id" | "personId">;

type Asked = {
  audience: "family" | "student";
  db: SchoolsDb;
  now: Date;
  /** Groups beside that class, such as a language's, whose marks are theirs too and never on its official paper. */
  groups?: readonly (Place & { schoolClass: { name: string } })[];
  /** The class they're in now, or were in last that year. */
  place: Place;
  school: SchoolFacts;
};

/**
 * Tests whose results are out, the newest first, in every class they were in this year: whoever moved keeps
 * what they were shown. The student's hour comes before the family's.
 */
async function readTests({
  audience,
  books,
  db,
  now,
  place,
  school,
}: Asked & { books: readonly MarkBook[] }) {
  const places = books.flatMap((book) => book.placesOf(place.personId));

  const asked = await db.query.assignments.findMany({
    orderBy: { resultsAt: "desc" },
    where: {
      classId: { in: places.map(({ classId }) => classId) },
      kind: "test",
      resultsAt: { lte: now },
    },
    with: { classSubject: { columns: { subjectKey: true } } },
  });

  const work = await readWorkSays({ asked, db, now, timeZone: school.timeZone });

  const scored = asked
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
              content: one.content,
              test: {
                assignmentId: one.id,
                outOf: says.outOf,
                points: says.points,
                subjectKey: one.classSubject.subjectKey,
                title: one.title ?? "",
              },
              workId: says.workId ?? "",
            },
          ]
        : [];
    });

  const tries = await db.query.works.findMany({
    columns: { id: true, variant: true },
    where: { id: { in: scored.map(({ workId }) => workId) } },
    with: { answers: { columns: { points: true, questionKey: true }, where: { round: 1 } } },
  });

  return scored.map(({ content, test, workId }) => ({
    ...test,
    skills: scoreSkills({
      content: readAssignmentContent({ content, kind: "test" }),
      work: tries.find(({ id }) => id === workId),
    }),
  }));
}

/** "Mathematics · Group B", since their own class may have the subject too. */
function nameInGroup(name: Localized, className: string): Localized {
  return Object.fromEntries(
    Object.entries(name).map(([language, text]) => [language, `${text} · ${className}`]),
  );
}

/**
 * Everything of one student's marks that reached them, or their family, by now: only what a teacher shared, once
 * its hour came. Null before anything was. A page and a family's download both read it here.
 */
export async function readShared(asked: Asked) {
  const { audience, db, groups = [], now, place, school } = asked;
  const { classId, personId } = place;

  const [book, ...others] = await Promise.all([
    readMarkBook({ classId, db, now, school }),
    ...groups.map((group) => readMarkBook({ classId: group.classId, db, now, school })),
  ]);

  const every = [
    ...book.subjects.map((subject) => ({ book, subject })),
    ...others.flatMap((other) =>
      other.subjects.map((subject) => ({
        book: other,
        subject: { ...subject, name: nameInGroup(subject.name, other.className) },
      })),
    ),
  ];

  const isShown = isSharedWith({ audience, now });

  const terms = book.rules.terms
    .map(({ key, name }) => ({
      key,
      name,
      subjects: every.flatMap(({ book: own, subject }) => {
        const term = own.termOf(personId, { subjectKey: subject.key, termKey: key });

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

  const tests = await readTests({ ...asked, books: [book, ...others] });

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
