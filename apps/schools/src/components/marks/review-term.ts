import { type SeenGrades } from "@zoonk/core/schools/marks/see-grades";
import { missingGrades } from "./missing-grade";
import { getTermScale, isGraded } from "./sheet-view";

type Term = SeenGrades["terms"][number];
export function reviewTerm({ grades, term }: { grades: SeenGrades; term: Term }) {
  const columns = grades.columns.filter((one) => one.termKey === term.key && !one.isRecovery);

  const students = grades.students.filter(
    ({ hasLeft, terms: own }) =>
      !hasLeft && own[term.key]?.isOurs && own[term.key]?.where === "here",
  );

  const gaps = missingGrades({ columns, students, termKey: term.key });

  const needsComment = (student: (typeof students)[number]) =>
    getTermScale({ scales: grades.scales, student, termKey: term.key })?.kind === "comment";

  const isStarted =
    isGraded({ columns, students, term }) || students.every((student) => needsComment(student));

  const showsComments = grades.hasComments || students.some((student) => needsComment(student));

  const required = students.find(
    (student) => needsComment(student) && !student.terms[term.key]?.hasComment,
  );

  const optional =
    !required &&
    !term.closedOn &&
    grades.may.changeMarks &&
    grades.hasComments &&
    students.find((student) => !student.terms[term.key]?.hasComment);

  const isMissing = (student: (typeof students)[number]) => {
    const own = student.terms[term.key];

    return (
      own !== undefined &&
      !own.isClosed &&
      ((!isStarted && !needsComment(student) && own.value === null) ||
        own.missing > 0 ||
        (needsComment(student) && !own.hasComment) ||
        gaps.some((one) => one.student === student))
    );
  };

  const waiting = students.filter((student) => isMissing(student));
  const ready = students.length - waiting.length;
  const people = students.toSorted((a, b) => Number(isMissing(b)) - Number(isMissing(a)));

  return {
    gaps,
    isMissing,
    isStarted,
    optional,
    people,
    ready,
    readyToPrint: waiting.length === 0 && term.openTests.length === 0,
    required,
    showsComments,
    students,
  };
}
