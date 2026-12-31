import "server-only";
import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { type WorkAnswer, eq, foundRow, tables } from "@zoonk/db";
import { safeAsync } from "@zoonk/utils/error";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toCheckResult } from "../../lesson-player/_utils/check-results";
import { gradeLessonAnswer } from "../../lesson-player/_utils/grade-lesson-answer";
import { getStepQuestion } from "../../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../../lesson-player/_utils/step-sample-answer";
import { type LessonStepCheckResult } from "../../lesson-player/contract";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { defineSchoolTask } from "../phone/define-school-task";
import { loadScreen } from "../work/answer-lesson";
import { holdWork } from "../work/hold-work";
import { readLessonAnswer } from "../work/lesson-answers";
import { openWords, sealWords } from "../work/own-words";
import { decideAnswer } from "../work/record-answers";
import { readSavedAnswer } from "../work/saved-answer";
import { toJson } from "../work/to-json";
import { askAboutStudent } from "./ask-about-student";
import { type NamesAround, leaveOut, listNamesAround, takeNamesOut } from "./names-around";
import { oweWatch, watchWords } from "./watch-words";

type Question = { stepId: string; workId: string };
type Help = "explanation" | "verdict";

type Claimed = {
  /** No model read these words before, so another looks in them for danger. */
  isNew: boolean;
  names: NamesAround;
  row: WorkAnswer;
};

async function patchAnswer(
  db: SchoolsDb,
  { answer, patch }: { answer: WorkAnswer; patch: object },
): Promise<void> {
  foundRow(
    await db
      .update(tables.workAnswers)
      .set({ answer: toJson({ ...readSavedAnswer(answer.answer), ...patch }) })
      .where(eq(tables.workAnswers.id, answer.id))
      .returning({ id: tables.workAnswers.id }),
  );
}

/** Takes the one question a model gets about an answer. Null when it was already asked, or has no use. */
async function claimHelp({
  practiceId,
  help,
  schoolId,
  stepId,
  workId,
}: Question & { help: Help; schoolId: string; practiceId?: string }): Promise<Claimed | null> {
  return workInSchool(schoolId, async ({ db }) => {
    const held = await holdWork(db, workId);

    const answer = await db.query.workAnswers.findFirst({
      orderBy: { round: "desc" },
      where: practiceId
        ? { questionKey: stepId, submissionId: practiceId, verdict: "practice", workId }
        : { questionKey: stepId, verdict: help === "verdict" ? "waiting" : "wrong", workId },
    });

    const { modelAskedAt } = answer ? readSavedAnswer(answer.answer) : {};

    if (!held || !answer || modelAskedAt?.[help]) {
      return null;
    }

    const now = new Date();

    await patchAnswer(db, {
      answer,
      patch: { modelAskedAt: { ...modelAskedAt, [help]: now.toISOString() } },
    });

    const isNew = answer.words !== null && !modelAskedAt;

    if (isNew) {
      await oweWatch(db, { isLookedAtNow: true, now, rowId: answer.id });
    }

    return { isNew, names: await listNamesAround(db, held.work.enrollmentId), row: answer };
  });
}

/**
 * Their answer with nobody's name in it. A name the question or its own answer uses is the question's, such as
 * an Ava who shares her apples, and stays, or a right answer would read as a wrong one.
 */
function readNamelessAnswer({
  names,
  row,
  step,
}: Pick<Claimed, "names" | "row"> & { step: Parameters<typeof getStepQuestion>[0] }) {
  const asked = `${getStepQuestion(step) ?? ""}\n${getStepSampleAnswer(step) ?? ""}`;

  const { putBack, texts } = takeNamesOut({
    names: leaveOut(names, asked),
    of: "answer",
    texts: row.words ? openWords(row.words) : [],
  });

  const words = row.words && sealWords(texts);
  return { answer: readLessonAnswer({ ...row, words }).answer, putBack };
}

/**
 * With nothing left this month no model judges or explains it, and whoever needs a person is still looked for in
 * their words.
 */
function watchAnyway(asked: Question & { help: Help }) {
  return async ({ schoolId }: { schoolId: string }): Promise<void> => {
    const claimed = await claimHelp({ ...asked, schoolId });

    if (claimed?.isNew) {
      await watchWords({ rowId: claimed.row.id, schoolId, tries: 0 });
    }
  };
}

/** Asks a model about an answer, with the look for danger its words owe. One that fails doesn't cut the other short. */
async function askWatched<Result>({
  ask,
  claimed: { isNew, row },
  schoolId,
}: {
  ask: () => Promise<Result>;
  claimed: Claimed;
  schoolId: string;
}): Promise<Result> {
  const [{ data, error }] = await Promise.all([
    safeAsync(ask),
    isNew && watchWords({ rowId: row.id, schoolId, tries: 0 }),
  ]);

  if (error) {
    throw error;
  }

  return data;
}

/**
 * Reads an answer code couldn't judge, if this student's work may be read now. Null leaves it with the
 * teacher, who can always change what the model said.
 */
export function readWaitingAnswer({
  stepId,
  practiceId,
  workId,
}: Question & { practiceId?: string }): Promise<LessonStepCheckResult | null> {
  return askAboutStudent({
    ask: async ({ schoolId }) => {
      const [claimed, screen] = await Promise.all([
        claimHelp({ help: "verdict", practiceId, schoolId, stepId, workId }),
        loadScreen(stepId),
      ]);

      if (!claimed || !screen || !("step" in screen.loaded)) {
        return null;
      }

      const { row } = claimed;
      const { step } = screen.loaded;
      const { answer, putBack } = readNamelessAnswer({ ...claimed, step });

      if (!answer) {
        return null;
      }

      const verdict = putBack(
        await askWatched({
          ask: () =>
            gradeLessonAnswer({
              answer,
              lesson: screen.row.lesson,
              staysPrivate: true,
              step,
              useModel: true,
            }),
          claimed,
          schoolId,
        }),
      );

      if (!verdict?.checked) {
        return null;
      }

      const isKept = await workInSchool(schoolId, async ({ db, school }) => {
        await holdWork(db, workId);
        const current = await db.query.workAnswers.findFirst({ where: { id: row.id } });

        // The teacher got to it first, and their word stands.
        if (current?.verdict !== (practiceId ? "practice" : "waiting")) {
          return false;
        }

        await patchAnswer(db, { answer: current, patch: { score: verdict.score } });

        await decideAnswer({
          answerId: row.id,
          db,
          markedById: null,
          points: null,
          timeZone: school.timeZone,
          verdict: verdict.isCorrect ? "right" : "wrong",
        });

        return true;
      });

      return isKept ? toCheckResult({ savedMistake: false, verdict }) : null;
    },
    whenOver: watchAnyway({ help: "verdict", stepId, workId }),
    workId,
  });
}

/**
 * Says why an answer missed, once for each. It's kept with the student's own answer and never on the
 * question everyone shares, where Zoonk keeps the ones its learners ask for.
 */
export async function explainGivenAnswer({ stepId, workId }: Question): Promise<string | null> {
  return askAboutStudent({
    ask: async ({ schoolId }) => {
      const [claimed, screen] = await Promise.all([
        claimHelp({ help: "explanation", schoolId, stepId, workId }),
        loadScreen(stepId),
      ]);

      if (!screen || !("step" in screen.loaded)) {
        return null;
      }

      if (!claimed) {
        return readExplanation({ schoolId, stepId, workId });
      }

      const { row } = claimed;
      const { picked } = readSavedAnswer(row.answer);
      const { lesson } = screen.row;
      const { step } = screen.loaded;
      const { answer, putBack } = readNamelessAnswer({ ...claimed, step });

      const { data } = await askWatched({
        ask: () =>
          explainWrongAnswer({
            analytics: { contentScope: "personal" },
            answer: answer && "text" in answer ? answer.text : (picked ?? ""),
            correctAnswer: getStepSampleAnswer(step) ?? "",
            country: null,
            language: lesson.language,
            question: getStepQuestion(step) ?? "",
            targetLanguage: lesson.targetLanguage,
          }),
        claimed,
        schoolId,
      });

      const explanation = putBack(data.explanation);

      if (explanation) {
        await workInSchool(schoolId, async ({ db }) => {
          await holdWork(db, workId);
          const current = foundRow(await db.query.workAnswers.findFirst({ where: { id: row.id } }));
          await patchAnswer(db, { answer: current, patch: { explanation } });
        });
      }

      return explanation;
    },
    whenOver: watchAnyway({ help: "explanation", stepId, workId }),
    workId,
  });
}

function readExplanation({
  schoolId,
  stepId,
  workId,
}: Question & { schoolId: string }): Promise<string | null> {
  return workInSchool(schoolId, async ({ db }) => {
    const answer = await db.query.workAnswers.findFirst({
      orderBy: { round: "desc" },
      where: { questionKey: stepId, verdict: "wrong", workId },
    });

    return (answer && readSavedAnswer(answer.answer).explanation) ?? null;
  });
}

export const askWhyWrong = defineSchoolTask({
  input: z.strictObject({ stepId: uuidSchema(), workId: uuidSchema() }),
  name: "askWhyWrong",
  /** Null when nobody may say it, or it couldn't be worked out. */
  output: z.object({ explanation: z.string().nullable() }),
  run: async (asked) => ({
    data: { explanation: await explainGivenAnswer(asked) },
    status: "ready",
  }),
});
