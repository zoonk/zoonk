import "server-only";
import { matching, tables } from "@zoonk/db";
import { type AnswerVerdict } from "@zoonk/db/enums";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { getSkillNameRows, toIdKey } from "../../library/_utils/shared-rows";
import { defineSchoolRead } from "../access/define-school-capability";
import { openOn } from "../access/school-day";
import { shaped } from "../access/shaped";
import { localizedSchema } from "../places/place-schema";
import { yearRulesSchema } from "../places/year-schema";
import { askedSkillSchema, withSkillNames } from "../tests/by-skill";
import { mayReadResults } from "../tests/may-read-results";
import { findOwnTestState } from "../tests/own-state";
import { isTryOver } from "../tests/test-clock";
import { readTestRules } from "../tests/test-rules";
import {
  FIRST_VERSION,
  type GivenQuestion,
  readAssignmentContent,
} from "../work/assignment-content";
import { readAnswerPair } from "../work/grade-question";
import { openWords } from "../work/own-words";
import { questionAnswerSchema } from "../work/question-answer";
import { readSavedAnswer } from "../work/saved-answer";
import { showQuestion } from "../work/show-question";
import { findLatestTry } from "../work/work-decision";

const questionSchema = z.object({
  asked: shaped("ShownQuestion"),
  /** Its key was wrong, so the point is everyone's, whatever they said. */
  everyoneGot: z.boolean(),
  id: z.string(),
  outOf: z.number(),
  points: z.number(),
  right: z.string().nullable(),
  skill: askedSkillSchema,
  steps: z.array(z.string()),
  /**
   * Partly right is a teacher's own points. Waiting is for their teacher to read. A dropped one has no right
   * answer.
   */
  went: z.enum(["blank", "dropped", "partly", "right", "waiting", "wrong"]),
  why: z.string().nullable(),
  yours: z.string().nullable(),
});

const testSchema = z.object({
  languages: z.array(z.string()),
  /** They have a try left. Until they don't, the right answers wait and `questions` is empty. */
  mayTryAgain: z.boolean(),
  outOf: z.number(),
  points: z.number(),
  questions: z.array(questionSchema),
  reply: z.string().nullable(),
  subjectName: localizedSchema,
  title: z.string(),
});

export type OwnTest = z.output<typeof testSchema>;

/** Whether they were right. What it gave them is another thing: everyone gets the point of a key that was wrong. */
function getWent({
  points,
  question,
  verdict,
}: {
  points: number;
  question: GivenQuestion;
  verdict: AnswerVerdict | undefined;
}): z.output<typeof questionSchema>["went"] {
  if (question.hasNoKey) {
    return "dropped";
  }

  if (verdict === "waiting" || verdict === "right") {
    return verdict;
  }

  if (points > 0 && !question.everyoneGetsPoints) {
    return "partly";
  }

  return verdict === "wrong" ? "wrong" : "blank";
}

/**
 * A student's own test once its results are out: their points, and once they can't take it again, what they said,
 * what was right and why. Null before that. It's found by their own work, so whoever changes class keeps
 * every review they were shown.
 */
export const seeOwnTest = defineSchoolRead({
  area: "marks",
  audiences: ["student"],
  complete: async (test) =>
    test && {
      ...test,
      questions: withSkillNames(
        test.questions,
        await getSkillNameRows(toIdKey(test.questions.map(({ skill }) => skill?.id))),
      ),
    },
  input: z.strictObject({ assignmentId: uuidSchema(), personId: uuidSchema() }),
  isOnPhone: true,
  name: "seeOwnTest",
  output: testSchema.nullable(),
  run: async ({ db, now, school }, { assignmentId, personId }) => {
    const assignment = await db.query.assignments.findFirst({
      where: { id: assignmentId },
      with: {
        classSubject: {
          columns: { subjectKey: true },
          with: { schoolClass: { columns: {}, with: { year: { columns: { rules: true } } } } },
        },
      },
    });

    if (assignment?.kind !== "test" || !assignment.resultsAt || assignment.resultsAt > now) {
      return null;
    }

    const { classId, classSubject, content, dueAt, kind, title } = assignment;
    const rules = readTestRules(assignment.rules);

    if (!mayReadResults({ now, teaches: false, test: assignment, timeZone: school.timeZone })) {
      return null;
    }

    const works = await db.query.works.findMany({
      where: { assignmentId, personId },
      with: { answers: { where: { round: 1 } } },
    });

    const work = findLatestTry(
      works.filter((one) => isTryOver({ closesAt: dueAt, now, work: one })),
    );

    if (!work) {
      return null;
    }

    const test = readAssignmentContent({ content, kind });
    const { languages, subjects } = yearRulesSchema.parse(classSubject.schoolClass.year.rules);

    const questions = (test.versions[work.variant ?? FIRST_VERSION] ?? []).flatMap(
      ({ choices, questionId }) => {
        const question = test.questions.find(({ id }) => id === questionId);
        const answer = work.answers.find(({ questionKey }) => questionKey === questionId);

        if (!question) {
          return [];
        }

        const given = answer?.words
          ? { text: openWords(answer.words).join("\n") }
          : questionAnswerSchema
              .nullable()
              .parse(answer ? readSavedAnswer(answer.answer).given : null);

        const points = question.everyoneGetsPoints ? question.points : (answer?.points ?? 0);

        return [
          {
            ...readAnswerPair({ answer: given, question }),
            asked: showQuestion({ choices, isHandedIn: true, question }),
            everyoneGot: question.everyoneGetsPoints === true,
            id: question.id,
            outOf: question.points,
            points,
            skill: question.skillId ? { id: question.skillId, name: "" } : null,
            went: getWent({ points, question, verdict: answer?.verdict }),
          },
        ];
      },
    );

    const sum = (key: "outOf" | "points") =>
      questions.reduce((total, question) => total + question[key], 0);

    const state = findOwnTestState({ now, rules, test: assignment, works });

    // Another try is for whoever is still in its class.
    const isHere = await db.$count(
      tables.enrollments,
      matching.enrollments({ AND: [openOn({ now, schools: [school] })], classId, personId }),
    );

    const mayTryAgain = state === "open" && isHere > 0;

    return {
      languages,
      mayTryAgain,
      outOf: sum("outOf"),
      points: sum("points"),
      questions: mayTryAgain ? [] : questions,
      reply: work.sentAt && work.sentAt <= now ? work.reply : null,
      subjectName: subjects.find(({ key }) => key === classSubject.subjectKey)?.name ?? {
        en: classSubject.subjectKey,
      },
      title: title ?? "",
    };
  },
  target: ({ personId }) => ({ person: personId }),
});
