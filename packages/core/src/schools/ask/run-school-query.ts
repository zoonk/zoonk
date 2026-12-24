import "server-only";
import { type QuestionGap } from "@zoonk/ai/tasks/schools/school-query-words";
import { askSchoolNow } from "../access/run-school-capability";
import { type SchoolAnswer } from "../access/school-answer";
import { readName } from "../places/read-name";
import { addUp } from "./add-up";
import { askBack } from "./ask-back";
import { countAttendance } from "./count-attendance";
import { countResultsBy } from "./count-results-by";
import { countStudentsBy } from "./count-students-by";
import { countFamiliesWaiting, countUnexplained } from "./count-waiting";
import { findPlans } from "./find-plans";
import { findTopicState } from "./find-topic-state";
import {
  type Counted,
  type NumbersAnswer,
  type PlansAnswer,
  type QueryAnswer,
  type QueryContext,
  type TopicsAnswer,
} from "./query-answer";
import { findPoint, inOrder, nameClass, nameGrade, nameKey } from "./query-parts";
import { listKinds, readQuestionFacts } from "./question-facts";
import { asksOfChange } from "./read-change";
import { type SchoolQuery } from "./school-query";

const toPlace = (by: SchoolQuery["by"]) => (by === "class" || by === "grade" ? by : "whole");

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

type Found = Counted | PlansAnswer | TopicsAnswer | "subject" | "when" | "where" | null;

/** Null when what it's about isn't there, such as a question about a topic that names none. */
function look(context: QueryContext): Promise<Found> {
  const { kind } = context.query;

  switch (kind) {
    case "attendance":
    case "away":
      return countAttendance(context);
    case "familiesWaiting":
      return countFamiliesWaiting(context);
    case "grades":
    case "questionsRight":
      return countResultsBy(context);
    case "nextFree":
    case "plans":
      return findPlans(context);
    case "students":
      return countPlaces(context);
    case "topic":
      return findTopicState(context);
    case "unexplained":
      return countUnexplained(context);
    default:
      return kind satisfies never;
  }
}

/** The numbers with what they're about, in the school's own words. */
function toAnswer(context: QueryContext, found: Counted): NumbersAnswer {
  const { facts, query, say } = context;

  const {
    by = query.by,
    change = null,
    comparedWith,
    parts,
    period = null,
    pointKey,
    termKey = null,
    unit,
  } = found;

  const term = facts.terms.find(({ key }) => key === (termKey ?? query.termKey));
  // Grades are compared with the term before, and attendance with the days before.
  const last =
    asksOfChange(query) && !period && term ? facts.terms[facts.terms.indexOf(term) - 1] : null;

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
    change,
    comparedWith:
      comparedWith || last
        ? { period: comparedWith ?? null, term: last ? say(last.name) : null }
        : null,
    is: "answer",
    parts,
    period,
    pointKey,
    query: { ...query, by },
    scope,
    term: term && !query.when ? say(term.name) : null,
    unit,
  };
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

  if (!isTheirs || !listKinds(facts).includes(query.kind)) {
    return { status: "notFound" };
  }

  const say = (name: Record<string, string>) =>
    readName({ language, languages: facts.languages, name });

  const context: QueryContext = { facts, query, say, schoolId };

  // Whether it changed is about the year when nobody says since when.
  if (gap && !(gap === "when" && asksOfChange(query))) {
    const asked = askBack(context, gap);

    // With one thing to choose there's nothing to ask.
    if (asked.choices.length > 1) {
      return { data: asked, status: "ready" };
    }
  }

  const found = await look(context);

  if (!found) {
    return { status: "notFound" };
  }

  if (typeof found === "string") {
    return { data: askBack(context, found), status: "ready" };
  }

  if ("is" in found) {
    return { data: found, status: "ready" };
  }

  return { data: toAnswer(context, found), status: "ready" };
}
