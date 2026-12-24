import "server-only";
import { type QuestionGap } from "@zoonk/ai/tasks/schools/school-query-words";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { readName } from "../places/read-name";
import { askBack } from "./ask-back";
import { type AttendancePart, countAttendanceBy } from "./count-attendance-by";
import { countResultsBy } from "./count-results-by";
import { countStudentsBy } from "./count-students-by";
import { type Counted, type QueryAnswer, type QueryContext } from "./query-answer";
import { findPoint, hideFew, inOrder, nameClass, nameGrade } from "./query-parts";
import { getPeriod } from "./query-period";
import { type QuestionFacts, listNumbers, readQuestionFacts } from "./question-facts";
import { type SchoolQuery } from "./school-query";

/** The whole school's in one read, or each of their classes' for whoever has no more. */
async function addUp<Read>({
  classIds,
  facts,
  read,
}: {
  classIds: readonly string[];
  facts: QuestionFacts;
  read: (classId: string | null) => Promise<Read[] | null>;
}): Promise<Read[]> {
  const whole = await read(null);

  if (whole) {
    return whole;
  }

  const own = facts.classes.filter(({ id }) => classIds.length === 0 || classIds.includes(id));
  const each = await Promise.all(own.map(({ id }) => read(id)));
  return each.flatMap((parts) => parts ?? []);
}

const sumOf = (parts: readonly AttendancePart[], what: "away" | "of" | "students") =>
  parts.reduce((total, part) => total + part[what], 0);

function mergeAttendance(parts: readonly AttendancePart[]): AttendancePart[] {
  return [...Map.groupBy(parts, ({ key }) => key)].map(([key, own]) => ({
    away: sumOf(own, "away"),
    key,
    of: sumOf(own, "of"),
    students: sumOf(own, "students"),
  }));
}

const toPlace = (by: SchoolQuery["by"]) => (by === "class" || by === "grade" ? by : "whole");

function nameKey(context: QueryContext, by: string, key: string): string | null {
  if (by === "class") {
    return nameClass(context, key);
  }

  return by === "grade" ? nameGrade(context, key) : null;
}

async function countAttendance(context: QueryContext): Promise<Counted | "when"> {
  const { facts, query, schoolId } = context;
  const { classIds, gradeKeys, number } = query;
  const period = getPeriod({ ...facts, ...query });

  if (!period) {
    return "when";
  }

  const by = query.by === "subject" ? "whole" : query.by;

  const parts = await addUp({
    classIds,
    facts,
    read: async (classId) => {
      const asked = { by, classId, classIds, gradeKeys, schoolId, ...period };
      const answer = await askSchoolNow(countAttendanceBy, asked);
      return answer.status === "ready" ? answer.data.parts : null;
    },
  });

  const counted = inOrder(
    context,
    mergeAttendance(parts).map(({ away, key, of, students }) => ({
      ...hideFew({
        before: null,
        key,
        name: nameKey(context, by, key),
        students,
        value: number === "away" ? away : (of - away) / of,
      }),
    })),
  );

  return {
    parts: counted,
    period,
    pointKey: findPoint({ parts: counted, point: query.point }),
    unit: number === "away" ? "count" : "share",
  };
}

async function countPlaces(context: QueryContext): Promise<Counted> {
  const { facts, query, schoolId } = context;
  const { classIds, gradeKeys } = query;
  const by = toPlace(query.by);

  const parts = await addUp({
    classIds,
    facts,
    read: async (classId) => {
      const answer = await askSchoolNow(countStudentsBy, {
        by,
        classId,
        classIds,
        gradeKeys,
        schoolId,
      });

      return answer.status === "ready" ? answer.data.parts : null;
    },
  });

  const counted = inOrder(
    context,
    [...Map.groupBy(parts, ({ key }) => key)].map(([key, own]) => ({
      before: null,
      key,
      name: nameKey(context, by, key),
      value: own.reduce((total, { students }) => total + students, 0),
    })),
  );

  return {
    parts: counted,
    pointKey: findPoint({ parts: counted, point: query.point }),
    unit: "count",
  };
}

function count(context: QueryContext): Promise<Counted | "subject" | "when"> {
  const { number } = context.query;

  if (number === "students") {
    return countPlaces(context);
  }

  return number === "attendance" || number === "away"
    ? countAttendance(context)
    : countResultsBy(context);
}

/**
 * Answers one question of the fixed list, reading each number as the person asking. What isn't theirs is
 * "not found", as everywhere, and what the question left out comes back as something to choose.
 */
export async function runSchoolQuery({
  gap,
  language,
  query,
  schoolId,
}: {
  /** What whoever wrote the query saw was missing. */
  gap?: QuestionGap | null;
  language: string;
  query: SchoolQuery;
  schoolId: string;
}): Promise<SchoolAnswer<QueryAnswer>> {
  const read = await readQuestionFacts(schoolId);

  if (read.status !== "ready") {
    return read;
  }

  const facts = read.data;

  const isTheirs = query.classIds.every((id) => facts.classes.some((one) => one.id === id));

  if (!isTheirs || !listNumbers(facts).includes(query.number)) {
    return { status: "notFound" };
  }

  const say = (name: Record<string, string>) =>
    readName({ language, languages: facts.languages, name });

  const context: QueryContext = { facts, query, say, schoolId };

  if (gap) {
    const asked = askBack(context, gap);

    // With one thing to choose there's nothing to ask.
    if (asked.choices.length > 1) {
      return { data: asked, status: "ready" };
    }
  }

  const counted = await count(context);

  if (typeof counted === "string") {
    return { data: askBack(context, counted), status: "ready" };
  }

  const { parts, period = null, pointKey, termKey = null, unit } = counted;
  const term = facts.terms.find(({ key }) => key === (termKey ?? query.termKey));
  const subjects = facts.classes.flatMap((one) => one.subjects);

  const scope = [
    ...query.subjectKeys.flatMap((key) => {
      const subject = subjects.find((one) => one.key === key);
      return subject ? [say(subject.name)] : [];
    }),
    ...query.gradeKeys.map((key) => nameGrade(context, key)),
    ...query.classIds.map((id) => nameClass(context, id)),
  ];

  return {
    data: {
      is: "answer",
      parts,
      period,
      pointKey,
      query,
      scope,
      term: term && !query.when ? say(term.name) : null,
      unit,
    },
    status: "ready",
  };
}
