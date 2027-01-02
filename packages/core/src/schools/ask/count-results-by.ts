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
    const cells = seen.cells.filter(({ isWriting }) => !isWriting);
    return { cells: byClass ? classes : cells, isWhole: true, termKey: seen.termKey };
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

const KEYS = {
  class: ({ classId }: Cell) => classId ?? "",
  grade: ({ gradeKey }: Cell) => gradeKey,
  subject: ({ subjectKey }: Cell) => subjectKey,
  whole: () => "whole",
} as const;

type Split = keyof typeof KEYS;

/**
 * The split that gives each number a name of its own, since two of them never become one: a teacher's two
 * classes of a grade, or the two grades of one class. Null when it takes a subject to tell them apart.
 */
function tellApart(cells: readonly Cell[], split: Split): Split | null {
  const count = (by: Split) => new Set(cells.map((cell) => KEYS[by](cell))).size;

  if (count(split) === cells.length) {
    return split;
  }

  if (count("subject") > 1) {
    return null;
  }

  if (count("class") === 1) {
    return "grade";
  }

  return count("grade") === 1 ? "class" : split;
}

/** "subject" when it has to be said which. */
export async function countResultsBy(context: QueryContext): Promise<Counted | "subject"> {
  const { facts, query } = context;
  const wanted = splitResults(query, facts.areas.results !== undefined);

  if (!wanted) {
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

  const split = tellApart(asked, wanted);

  if (!split) {
    return "subject";
  }

  const known = new Map(
    facts.classes.flatMap((one) => one.subjects).map(({ key, name }) => [key, name]),
  );

  const keyOf = KEYS[split];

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

  // Beside other classes, one of several grades has no number: it has one for each.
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
    by: split,
    change: readChange({ isSeries: false, parts: single, point: query.point, pointKey: named }),
    parts: single,
    pointKey: named,
    termKey,
    unit: "share",
  };
}
