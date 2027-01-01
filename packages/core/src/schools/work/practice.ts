import "server-only";
import { type WorkAnswer, eq, foundRow, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { studyAnswerInputSchema } from "../../sessions/contract";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { shaped } from "../access/shaped";
import { signedQuestionsSchema } from "../places/signing-schema";
import { oweTallies } from "../results/owe-tallies";
import { readSignedQuestions } from "../signing/read-signing";
import { answerQuestions } from "./answer-questions";
import { FIRST_VERSION, type GivenQuestion, readAssignmentContent } from "./assignment-content";
import { explainAnswer } from "./explain-answer";
import { finishedLessonFields } from "./finish-lesson";
import { holdWork } from "./hold-work";
import { findOpenTry, openTry } from "./open-try";
import { showQuestion } from "./show-question";
import { findSelfInClass } from "./student-in-class";

const STUDENT = ["student"] as const;
/** Longer than anyone looks at one question. */
const LONGEST_ANSWER_MS = 3_600_000;

const practiceSchema = z.object({
  questions: z.array(shaped("PracticeQuestion")),
  signed: signedQuestionsSchema.nullable(),
  title: z.string(),
  /** Null before they start. */
  workId: uuidSchema().nullable(),
});

async function readPractice(db: SchoolsDb, assignmentId: string) {
  const { classSubjectId, content, kind, title } = foundRow(
    await db.query.assignments.findFirst({ where: { id: assignmentId } }),
  );

  if (kind !== "practice") {
    return null;
  }

  const { questions, versions } = readAssignmentContent({ content, kind });
  const asked = versions[FIRST_VERSION] ?? [];

  return {
    asked: asked.flatMap(({ choices, questionId }) => {
      const question = questions.find(({ id }) => id === questionId);
      return question ? [{ choices, question }] : [];
    }),
    classSubjectId,
    title: title ?? "",
  };
}

/** A recording's words, once this try has an answer to every question about it. */
async function readTranscript({
  asked,
  db,
  set,
  workId,
}: {
  asked: NonNullable<Awaited<ReturnType<typeof readPractice>>>["asked"];
  db: SchoolsDb;
  set: GivenQuestion["set"];
  workId: string;
}) {
  if (!set?.listening) {
    return null;
  }

  const answers = await db.query.workAnswers.findMany({
    columns: { questionKey: true },
    where: { workId },
  });

  const answered = new Set(answers.map(({ questionKey }) => questionKey));
  const about = asked.filter(({ question }) => question.set?.id === set.id);
  return about.every(({ question }) => answered.has(question.id)) ? set.listening.transcript : null;
}

/** Practice as its student sees it, with what they've answered in the open try. It starts nothing. */
export const seePractice = defineSchoolRead({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  name: "seePractice",
  needsLessons: true,
  output: practiceSchema.nullable(),
  run: async (given, { assignmentId }) => {
    const { actor, db, school } = given;
    const found = await findSelfInClass(given);
    const practice = await readPractice(db, assignmentId);

    if (!found || !practice) {
      return null;
    }

    const { latest } = findOpenTry(
      await db.query.works.findMany({ where: { assignmentId, enrollmentId: found.student.id } }),
    );

    const answers = latest
      ? await db.query.workAnswers.findMany({ where: { workId: latest.id } })
      : ([] as WorkAnswer[]);

    return {
      questions: practice.asked.map(({ choices, question }) => {
        const answer = answers.find(({ questionKey }) => questionKey === question.id);

        return {
          ...showQuestion({ choices, question }),
          answered: answer ? { isCorrect: answer.verdict === "right" } : null,
        };
      }),
      signed: await readSignedQuestions({
        classSubjectId: practice.classSubjectId,
        db,
        personId: actor.personId,
        questions: practice.asked.map(({ question }) => question),
        school,
      }),
      title: practice.title,
      workId: latest?.id ?? null,
    };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

export const startPractice = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ assignmentId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "startPractice",
  needsLessons: true,
  output: z.object({ workId: uuidSchema() }),
  run: async (given, { assignmentId }) => {
    const { db, now } = given;
    const found = await findSelfInClass(given);

    if (!found || !(await readPractice(db, assignmentId))) {
      return refuse("notForYou");
    }

    if (!found.isYearOpen) {
      return refuse("yearClosed");
    }

    const { student } = found;
    const workId = await openTry({ assignmentId, db, now, student, variant: FIRST_VERSION });
    return { after: {}, before: null, output: { workId } };
  },
  target: ({ assignmentId }) => ({ assignment: assignmentId }),
});

/** Saved once however often it's sent. The verdict is of what was saved, with the right answer and why. */
export const answerPractice = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({
    answer: studyAnswerInputSchema.shape.answer,
    durationMs: z.int().min(0).max(LONGEST_ANSWER_MS),
    questionId: uuidSchema(),
    submissionId: uuidSchema(),
    workId: uuidSchema(),
  }),
  isOnPhone: true,
  isOwnWork: true,
  name: "answerPractice",
  needsLessons: true,
  output: z.object({ feedback: shaped("PracticeFeedback").nullable() }),
  run: async ({ db, now }, { answer, durationMs, questionId, submissionId, workId }) => {
    const held = await holdWork(db, workId);
    const practice = held && (await readPractice(db, held.assignment.id));
    const asked = practice?.asked.find(({ question }) => question.id === questionId);

    if (!held || !practice || !asked) {
      return refuse("notForYou");
    }

    const { assignment, work } = held;

    // Sent again after the try ended, it still hears what was saved.
    const [recorded] = await answerQuestions({
      answers:
        work.state === "started"
          ? [{ answer, answeredAt: now, durationMs, questionId, submissionId, via: "screen", work }]
          : [],
      assignmentId: assignment.id,
      db,
    });

    const saved =
      recorded && recorded.status !== "refused"
        ? recorded.answer
        : await db.query.workAnswers.findFirst({ where: { questionKey: questionId, workId } });

    // Another tab answered this question first, and that one stands.
    if (saved?.submissionId !== submissionId) {
      return { after: {}, before: null, output: { feedback: null } };
    }

    return {
      after: {},
      before: null,
      output: {
        feedback: {
          blank: false,
          hyperdrive: { level: 1, streak: 0 },
          isCorrect: saved.verdict === "right",
          mistakeFixed: false,
          reinforcementLessons: null,
          savedToNotebook: false,
          transcript: await readTranscript({
            asked: practice.asked,
            db,
            set: asked.question.set,
            workId,
          }),
          trap: null,
          ...toShown(explainAnswer({ ...asked, answer })),
        },
      },
    };
  },
  target: ({ workId }) => ({ work: workId }),
});

function toShown({
  correctAnswer,
  explanation,
  formattedAnswer,
  workedSteps,
}: ReturnType<typeof explainAnswer>) {
  return { correctAnswer, explanation, formattedAnswer, workedSteps };
}

/** Ends the try once every question has an answer. Ending it twice says the same. */
export const finishPractice = defineSchoolChange({
  area: "learning",
  audiences: STUDENT,
  input: z.strictObject({ workId: uuidSchema() }),
  isOnPhone: true,
  isOwnWork: true,
  name: "finishPractice",
  needsLessons: true,
  output: z.object({ finished: z.object(finishedLessonFields).nullable() }),
  run: async ({ db, now }, { workId }) => {
    const held = await holdWork(db, workId);
    const practice = held && (await readPractice(db, held.assignment.id));

    if (!held || !practice) {
      return refuse("notForYou");
    }

    const answers = await db.query.workAnswers.findMany({ where: { workId } });
    const count = (verdict: string) => answers.filter((one) => one.verdict === verdict).length;

    if (answers.length < practice.asked.length) {
      return { after: {}, before: null, output: { finished: null } };
    }

    if (held.work.state === "started") {
      foundRow(
        await db
          .update(tables.works)
          .set({ finishedAt: now, state: "finished" })
          .where(eq(tables.works.id, workId))
          .returning({ id: tables.works.id }),
      );

      await oweTallies(db, { assignmentIds: [held.assignment.id] });
    }

    const finished = { right: count("right"), waiting: count("waiting"), wrong: count("wrong") };
    return { after: {}, before: null, output: { finished } };
  },
  target: ({ workId }) => ({ work: workId }),
});
