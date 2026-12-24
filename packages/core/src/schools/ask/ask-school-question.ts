import "server-only";
import {
  type SchoolQuestionSchema,
  readSchoolQuestion,
} from "@zoonk/ai/tasks/schools/read-school-question";
import { QUESTION_REFUSALS } from "@zoonk/ai/tasks/schools/school-query-words";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { safeAsync, withoutPayload } from "@zoonk/utils/error";
import { SUPPORTED_LOCALES } from "@zoonk/utils/locale";
import { reportFailure } from "@zoonk/utils/logger";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSession } from "../../users/get-session";
import { returnTry, takeTry } from "../access/daily-tries";
import { type SchoolAnswer } from "../access/school-answer";
import { workInSchool } from "../access/work-in-school";
import { isAiToolOn } from "../ai/ai-tools";
import { askAboutContent } from "../ai/ask-about-content";
import { hideNames, showSomeNames } from "../messages/hide-names";
import { listNameWords } from "../messages/names-of-school";
import { type TaskAnswer, defineSchoolTask } from "../phone/define-school-task";
import { readName } from "../places/read-name";
import { queryAnswerSchema } from "./query-answer";
import { type QuestionFacts, listKinds, readQuestionFacts } from "./question-facts";
import { runSchoolQuery } from "./run-school-query";
import { MAX_TOPIC, type SchoolQuery, schoolQuerySchema } from "./school-query";

const MOST_A_DAY = 60;
const MAX_QUESTION = 300;

export const askQuestionInput = z.strictObject({
  language: z.enum(SUPPORTED_LOCALES),
  said: z.string().trim().min(1).max(MAX_QUESTION),
  schoolId: uuidSchema(),
});

export const answerQueryInput = z.strictObject({
  language: z.enum(SUPPORTED_LOCALES),
  query: schoolQuerySchema,
  schoolId: uuidSchema(),
});

const refusedSchema = z
  .object({ is: z.literal("refused"), why: z.enum([...QUESTION_REFUSALS, "notHere"]) })
  .meta({ id: "SchoolQuestionRefused" });

const questionAnswerSchema = z.union([queryAnswerSchema, refusedSchema]);

export type QuestionAnswer = z.output<typeof questionAnswerSchema>;
export type AnsweredQuestion = TaskAnswer<QuestionAnswer>;

const refused = (why: z.output<typeof refusedSchema>["why"]) =>
  ({ data: { is: "refused", why }, status: "ready" }) as const;

type Asked = z.output<typeof askQuestionInput>;

/** Nothing of a person leaves the school: not in the question, and not in what a class is called. */
async function askModel({
  asked: { language, said, schoolId },
  facts,
  names,
}: {
  asked: Asked;
  facts: QuestionFacts;
  names: readonly string[];
}): Promise<SchoolQuestionSchema> {
  const { classes, grades, languages, terms, today } = facts;
  const say = (name: Record<string, string>) => readName({ language, languages, name });

  const subjects = new Map(
    classes.flatMap((one) => one.subjects).map(({ key, name }) => [key, say(name)]),
  );

  const weekday = new Intl.DateTimeFormat("en", { timeZone: "UTC", weekday: "long" }).format(
    parseIsoDay(today),
  );

  const hidden = hideNames(said, names);

  const { data } = await askAboutContent({
    ask: () =>
      readSchoolQuestion({
        analytics: { contentScope: "personal", schoolId },
        classes: classes.map(({ name }, index) => ({
          key: `c${index}`,
          name: hideNames(name, names).text,
        })),
        grades: grades.map(({ key, name }) => ({ key, name: say(name) })),
        kinds: listKinds(facts),
        question: hidden.text,
        subjects: [...subjects].map(([key, name]) => ({ key, name })),
        // Which one is "last term" is a sum with dates, so it's ours to do.
        terms: terms.map((term, index) => ({
          ...term,
          is:
            ({ [terms.length - 1]: "this term", [terms.length - 2]: "last term" } as const)[
              index
            ] ?? null,
          name: say(term.name),
        })),
        today: `${today}, ${weekday}`,
      }),
    schoolId,
  });

  // Somebody's name may be a word of the topic, such as Rosa Parks where a Rosa studies.
  return { ...data, topic: data.topic && showSomeNames(data.topic, hidden.names) };
}

/** What a model chose, by our own keys. Null for one that names what this school doesn't have. */
function toQuery({
  data,
  facts: { classes, grades, terms },
}: {
  data: SchoolQuestionSchema;
  facts: Pick<QuestionFacts, "classes" | "grades" | "terms">;
}): SchoolQuery | null {
  const byKey = new Map(classes.map(({ id }, index) => [`c${index}`, id]));
  const subjects = new Set(classes.flatMap((one) => one.subjects).map(({ key }) => key));

  const isKnown =
    data.classes.every((key) => byKey.has(key)) &&
    data.grades.every((key) => grades.some((grade) => grade.key === key)) &&
    data.subjects.every((key) => subjects.has(key)) &&
    (data.term === null || terms.some(({ key }) => key === data.term));

  // It may still ask what about, with the rest of the question kept.
  const kind = data.kind ?? (data.askBack === "kind" ? "attendance" : null);

  return isKnown && kind
    ? {
        by: data.by ?? "whole",
        classIds: data.classes.flatMap((key) => byKey.get(key) ?? []),
        gradeKeys: data.grades,
        kind,
        point: data.point,
        subjectKeys: data.subjects,
        termKey: data.term,
        topic: data.topic?.trim().slice(0, MAX_TOPIC) || null,
        when: data.when,
      }
    : null;
}

/**
 * Answers somebody's question about their school. A model says only which of our queries it is, from a
 * question with nobody's name in it, and our code counts within what this person may see.
 */
export async function askSchoolQuestion(asked: Asked): Promise<AnsweredQuestion> {
  const { language, schoolId } = asked;
  const [session, read] = await Promise.all([getSession(), readQuestionFacts(schoolId)]);

  if (!session || read.status !== "ready") {
    return read.status === "ready" ? { status: "signedOut" } : read;
  }

  const facts = read.data;

  // They reach this school, so whom to leave out of the question may be looked up in it.
  const known = await workInSchool(schoolId, async ({ db, school }) => ({
    isOn: isAiToolOn(school.settings, "questions"),
    names: await listNameWords(db),
  }));

  if (!known?.isOn || listKinds(facts).length === 0) {
    return { status: "notFound" };
  }

  const taken = await takeTry({ key: `school-question:${session.user.id}`, limit: MOST_A_DAY });

  if (!taken) {
    return { status: "tooMany" };
  }

  const { data, error } = await safeAsync(() => askModel({ asked, facts, names: known.names }));

  if (error) {
    // Nothing came of it, so it doesn't count.
    await returnTry(taken);
    reportFailure("A question about a school couldn't be read", { error: withoutPayload(error) });
    return { reason: "failed", status: "refused" };
  }

  if (data.refuse) {
    return refused(data.refuse);
  }

  const query = toQuery({ data, facts });

  if (!query) {
    return refused("other");
  }

  const answer = await runSchoolQuery({ gap: data.askBack, language, query, schoolId });
  return answer.status === "notFound" ? refused("notHere") : answer;
}

/** The same question again with something chosen, or another time: no model is asked. */
export function answerSchoolQuery(
  asked: z.output<typeof answerQueryInput>,
): Promise<SchoolAnswer<QuestionAnswer>> {
  return runSchoolQuery(asked);
}

export const askAboutSchool = defineSchoolTask({
  input: askQuestionInput,
  name: "askAboutSchool",
  output: questionAnswerSchema,
  run: askSchoolQuestion,
});

export const answerAboutSchool = defineSchoolTask({
  input: answerQueryInput,
  name: "answerAboutSchool",
  output: questionAnswerSchema,
  run: answerSchoolQuery,
});
