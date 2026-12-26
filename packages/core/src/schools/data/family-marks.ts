import "server-only";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { type Shared, readShared } from "../marks/read-shared";
import { nameOutcome } from "../marks/report-card";
import { type RecordMark, type RecordResult, type Writers } from "./record-writers";

export type FamilyMarks = { marks: RecordMark[]; results: RecordResult[] };

const NOTHING: FamilyMarks = { marks: [], results: [] };

function toMarks({ terms, tests }: Shared, writers: Writers): RecordMark[] {
  const { toMark, toSubject, toTerm } = writers;

  const parts = terms
    .toReversed()
    .flatMap(({ key: termKey, subjects }) =>
      subjects.flatMap(({ gradeKey, key, parts: own }) =>
        own.map((part) => ({ ...part, gradeKey, key, termKey })),
      ),
    );

  const inTerms = new Set(parts.map(({ assignmentId }) => assignmentId));

  return [
    ...parts.map(({ cell, gradeKey, key, kind, termKey, title }) => ({
      subject: toSubject(key),
      term: toTerm(termKey),
      title,
      value: toMark({ gradeKey, kind, value: cell.value }),
    })),
    // A test's results are out before its term is.
    ...tests
      .filter(({ assignmentId }) => !inTerms.has(assignmentId))
      .map(({ outOf, points, subjectKey, title }) => ({
        subject: toSubject(subjectKey),
        term: "",
        title,
        value: `${points}/${outOf}`,
      })),
  ];
}

/** Each term's result with the teacher's words, and how the year ended once that was shared too. */
function toResults({ paper, subjects }: Shared, writers: Writers): RecordResult[] {
  const { toSubject, toTerm, toValue } = writers;
  const [student] = paper.students;
  const keyOf = new Map(subjects.map(({ id, key }) => [id, key]));
  const outcome = student?.outcome && nameOutcome(student.outcome, paper.words);

  const bySubject = (student?.subjects ?? []).flatMap(({ id, terms, year }) => {
    const subject = toSubject(keyOf.get(id) ?? "");

    return [
      ...paper.terms.flatMap(({ key }) => {
        const term = terms[key];

        return term
          ? [
              {
                comment: term.comment ?? "",
                subject,
                term: toTerm(key),
                value: toValue(term.value, term.gradeKey),
              },
            ]
          : [];
      }),
      ...(year === null
        ? []
        : [{ comment: "", subject, term: paper.yearName, value: toValue(year) }]),
    ];
  });

  return [
    ...bySubject,
    ...(outcome ? [{ comment: "", subject: "", term: paper.yearName, value: outcome }] : []),
  ];
}

/** One year's grades as a family reads them on its child's page, and nothing before its hour. */
export async function readFamilyMarks({
  isLast,
  writers,
  ...asked
}: {
  db: SchoolsDb;
  /** Someone who changed class has all of a year's marks in the last one. */
  isLast: boolean;
  now: Date;
  place: { classId: string; id: string; personId: string };
  school: SchoolFacts;
  writers: Writers;
}): Promise<FamilyMarks> {
  const shared = isLast ? await readShared({ audience: "family", ...asked }) : null;

  return shared
    ? { marks: toMarks(shared, writers), results: toResults(shared, writers) }
    : NOTHING;
}
