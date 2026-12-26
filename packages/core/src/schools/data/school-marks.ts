import "server-only";
import { type Contribution, closedTermSchema } from "../marks/closed-term";
import { isHabit } from "../marks/mark-columns";
import { type FamilyMarks } from "./family-marks";
import { type EnrolledRow } from "./read-students";
import { type Writers } from "./record-writers";

type Result = EnrolledRow["results"][number];

const toMarkKey = ({ columnId, enrollmentId }: Pick<Contribution, "columnId" | "enrollmentId">) =>
  `${columnId}:${enrollmentId}`;

/** Everything a closed term was made of, homework and tests included, which have no row of their own. */
function readClosedTerm({ calculated, classSubjectId, closedAt, termKey }: Result) {
  return closedAt && classSubjectId && termKey ? closedTermSchema.parse(calculated) : null;
}

/** The marks these students' closed terms have, whichever class closed them. */
export function listClosedMarks(enrollments: readonly EnrolledRow[]): ReadonlySet<string> {
  return new Set(
    enrollments.flatMap(({ results }) =>
      results.flatMap((result) => readClosedTerm(result)?.parts.map(toMarkKey) ?? []),
    ),
  );
}

/** Everything the school has: a closed term as it was closed, and the marks of the ones still open. */
export function toSchoolMarks({
  closedMarks,
  row,
  writers: { toMark, toSubject, toTerm, toValue },
}: {
  closedMarks: ReadonlySet<string>;
  row: EnrolledRow;
  writers: Writers;
}): FamilyMarks {
  const terms = row.results.map((result) => ({ closed: readClosedTerm(result), result }));

  return {
    marks: [
      ...terms.flatMap(({ closed, result: { classSubject, termKey } }) =>
        (closed?.parts ?? []).map(({ cell, kind, title }) => ({
          subject: toSubject(classSubject?.subjectKey ?? ""),
          term: toTerm(termKey ?? ""),
          title,
          value: toMark({ gradeKey: closed?.gradeKey, kind, value: cell.value }),
        })),
      ),
      ...row.marks
        .filter((mark) => !closedMarks.has(toMarkKey(mark)))
        .map(({ column, isExcused, level, number }) => ({
          subject: toSubject(column.classSubject.subjectKey),
          term: toTerm(column.termKey),
          title: column.title,
          value: isExcused
            ? ""
            : toMark({ kind: isHabit(column) ? "habit" : "byHand", value: level ?? number }),
        })),
    ],
    results: terms.flatMap(({ closed, result: { classSubject, comment, termKey } }) =>
      classSubject && termKey
        ? [
            {
              comment: comment ?? "",
              subject: toSubject(classSubject.subjectKey),
              term: toTerm(termKey),
              value: toValue(closed?.value, closed?.gradeKey),
            },
          ]
        : [],
    ),
  };
}
