import "server-only";
import { askSchoolNow } from "../access/run-school-capability";
import { seeResults } from "../results/see-results";
import { type Counted, type QueryContext } from "./query-answer";
import { findPoint, inOrder, nameClass, nameGrade } from "./query-parts";
import { listGraded } from "./question-facts";
import { readChange } from "./read-change";
import { type SchoolQuery } from "./school-query";
import { seeOwnResults } from "./see-own-results";

type Cell = {
  before: number | null;
  classId?: string;
  gradeKey: string;
  share: number | null;
  subjectKey: string;
};

/**
 * The grades each number belongs to, straight from what Results shows and never added up: a sum of some of
 * them, taken from another, would say what a class too small to show has.
 */
async function readCells(
  context: QueryContext,
): Promise<{ cells: Cell[]; isWhole: boolean; termKey: string | null }> {
  const { facts, query, schoolId } = context;
  const measure = query.kind === "grades" ? "marks" : "answers";
  const { termKey } = query;

  if (facts.areas.results) {
    const answer = await askSchoolNow(seeResults, { measure, schoolId, termKey });
    const seen = answer.status === "ready" ? answer.data : null;

    if (!seen || seen.measure !== measure) {
      return { cells: [], isWhole: true, termKey: seen?.termKey ?? null };
    }

    const byClass = query.by === "class" || query.classIds.length > 0;
    const classes = seen.classes.map(({ id, ...cell }) => ({ ...cell, classId: id }));
    return { cells: byClass ? classes : seen.cells, isWhole: true, termKey: seen.termKey };
  }

  const own = listGraded(facts)
    .filter(({ id }) => query.classIds.length === 0 || query.classIds.includes(id))
    .flatMap(({ id: classId, subjects }) =>
      subjects
        .filter(({ key }) => query.subjectKeys.length === 0 || query.subjectKeys.includes(key))
        .map(({ id, key }) => ({ classId, classSubjectId: id, subjectKey: key })),
    );

  const answers = await Promise.all(
    own.map(async ({ classId, classSubjectId, subjectKey }) => {
      const answer = await askSchoolNow(seeOwnResults, { classSubjectId, measure, termKey });

      const { parts, termKey: read } =
        answer.status === "ready" ? answer.data : { parts: [], termKey: null };

      return { cells: parts.map((part) => ({ ...part, classId, subjectKey })), read };
    }),
  );

  return {
    cells: answers.flatMap(({ cells }) => cells),
    isWhole: false,
    termKey: answers.find(({ read }) => read)?.read ?? null,
  };
}

/** Which way grades can be split, from what the question said. Null for what it still has to say. */
function splitResults({ by, classIds, gradeKeys, subjectKeys }: SchoolQuery, isWhole: boolean) {
  const isOnePlace = classIds.length === 1 || (classIds.length === 0 && gradeKeys.length === 1);
  const isOneSubject = subjectKeys.length === 1;

  if (isOnePlace && (by !== "class" || classIds.length === 1)) {
    return isOneSubject && by !== "subject" ? "whole" : "subject";
  }

  if (!isOneSubject) {
    return null;
  }

  return by === "class" || classIds.length > 1 || !isWhole ? "class" : "grade";
}

/** "subject" when it has to be said which. */
export async function countResultsBy(context: QueryContext): Promise<Counted | "subject"> {
  const { facts, query } = context;
  const split = splitResults(query, facts.areas.results !== undefined);

  if (!split) {
    return "subject";
  }

  const { cells, termKey } = await readCells(context);
  const { classIds, gradeKeys, subjectKeys } = query;

  const asked = cells.filter(
    ({ classId, gradeKey, subjectKey }) =>
      (classIds.length === 0 || (classId !== undefined && classIds.includes(classId))) &&
      (gradeKeys.length === 0 || gradeKeys.includes(gradeKey)) &&
      (subjectKeys.length === 0 || subjectKeys.includes(subjectKey)),
  );

  const known = new Map(
    facts.classes.flatMap((one) => one.subjects).map(({ key, name }) => [key, name]),
  );

  const keyOf = (cell: Cell) =>
    ({ class: cell.classId ?? "", grade: cell.gradeKey, subject: cell.subjectKey, whole: "whole" })[
      split
    ];

  const nameOf = (cell: Cell) =>
    ({
      class: nameClass(context, cell.classId ?? ""),
      grade: nameGrade(context, cell.gradeKey),
      subject: context.say(known.get(cell.subjectKey) ?? { en: cell.subjectKey }),
      whole: null,
    })[split];

  const parts = asked.map((cell) => ({
    before: cell.share === null ? null : cell.before,
    key: keyOf(cell),
    name: nameOf(cell),
    value: cell.share,
  }));

  // A class of several grades has a number for each, and one that's neither would be made up.
  const single = inOrder(
    context,
    parts.filter(({ key }) => parts.filter((one) => one.key === key).length === 1),
  );

  /** With one class behind it, the number is its teacher's. Classes are never put one over another. */
  const isSomebodys = (key: string) => {
    const cell = asked.find((one) => keyOf(one) === key);

    const behind = facts.classes.filter(
      ({ gradeKeys: ofClass, subjects }) =>
        cell &&
        ofClass.includes(cell.gradeKey) &&
        subjects.some((subject) => subject.key === cell.subjectKey),
    );

    return behind.length < 2;
  };

  const pointKey = split === "class" ? null : findPoint({ parts: single, point: query.point });

  const named = pointKey && !isSomebodys(pointKey) ? pointKey : null;

  return {
    change: readChange({ isSeries: false, parts: single, point: query.point, pointKey: named }),
    parts: single,
    pointKey: named,
    termKey,
    unit: "share",
  };
}
