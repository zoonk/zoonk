import "server-only";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolRead } from "../access/define-school-capability";
import { shaped } from "../access/shaped";
import { localizedSchema } from "../places/place-schema";
import { isTryOver } from "../tests/test-clock";
import { FIRST_VERSION, readAssignmentContent } from "../work/assignment-content";
import { readAnswerPair } from "../work/grade-question";
import { openWords } from "../work/own-words";
import { questionAnswerSchema } from "../work/question-answer";
import { readSavedAnswer } from "../work/saved-answer";
import { showQuestion } from "../work/show-question";
import { findStudentInClass } from "../work/student-in-class";
import { findLatestTry } from "../work/work-decision";

type ShownQuestion = ReturnType<typeof showQuestion>;

const questionSchema = z.object({
  asked: shaped<ShownQuestion>("ShownQuestion"),
  id: z.string(),
  outOf: z.number(),
  points: z.number(),
  right: z.string().nullable(),
  steps: z.array(z.string()),
  /** Partly right is a teacher's own points. Waiting is for their teacher to read. */
  went: z.enum(["blank", "partly", "right", "waiting", "wrong"]),
  why: z.string().nullable(),
  yours: z.string().nullable(),
});

const testSchema = z.object({
  languages: z.array(z.string()),
  outOf: z.number(),
  points: z.number(),
  questions: z.array(questionSchema),
  reply: z.string().nullable(),
  subjectName: localizedSchema,
  title: z.string(),
});

export type OwnTest = z.output<typeof testSchema>;

function getWent({
  outOf,
  points,
  verdict,
}: {
  outOf: number;
  points: number;
  verdict: string | undefined;
}): z.output<typeof questionSchema>["went"] {
  if (verdict === "waiting") {
    return "waiting";
  }

  if (points >= outOf) {
    return "right";
  }

  if (points > 0) {
    return "partly";
  }

  return verdict === undefined || verdict === "notAnAnswer" ? "blank" : "wrong";
}

/** A student's own test once its results are out: what they said, what was right and why. Null before that. */
export const seeOwnTest = defineSchoolRead({
  area: "marks",
  audiences: ["student"],
  input: z.strictObject({ assignmentId: uuidSchema() }),
  name: "seeOwnTest",
  output: testSchema.nullable(),
  run: async ({ actor, db, now, target }, { assignmentId }) => {
    const { classId } = target;
    const found = await findStudentInClass({ classId, db, personId: actor.personId });

    const { classSubject, content, dueAt, kind, resultsAt, title } =
      await db.assignment.findUniqueOrThrow({
        include: { classSubject: { select: { subjectKey: true } } },
        where: { id: assignmentId },
      });

    if (!found || kind !== "test" || !resultsAt || resultsAt > now) {
      return null;
    }

    const works = await db.work.findMany({
      include: { answers: { where: { round: 1 } } },
      where: { assignmentId, enrollmentId: found.student.id },
    });

    const work = findLatestTry(
      works.filter((one) => isTryOver({ closesAt: dueAt, now, work: one })),
    );

    if (!work) {
      return null;
    }

    const test = readAssignmentContent({ content, kind });
    const { languages, subjects } = found.rules;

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
            asked: showQuestion({ choices, question }),
            id: question.id,
            outOf: question.points,
            points,
            went: getWent({ outOf: question.points, points, verdict: answer?.verdict }),
          },
        ];
      },
    );

    const sum = (key: "outOf" | "points") =>
      questions.reduce((total, question) => total + question[key], 0);

    return {
      languages,
      outOf: sum("outOf"),
      points: sum("points"),
      questions,
      reply: work.sentAt && work.sentAt <= now ? work.reply : null,
      subjectName: subjects.find(({ key }) => key === classSubject.subjectKey)?.name ?? {
        en: classSubject.subjectKey,
      },
      title: title ?? "",
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});
