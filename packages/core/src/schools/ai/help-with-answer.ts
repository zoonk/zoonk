import "server-only";
import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { type WorkAnswer } from "@zoonk/db";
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
import { listNamesIn } from "../messages/hide-names";
import { defineSchoolTask } from "../phone/define-school-task";
import { loadScreen } from "../work/answer-lesson";
import { holdWork } from "../work/hold-work";
import { readLessonAnswer } from "../work/lesson-answers";
import { openWords, sealWords } from "../work/own-words";
import { decideAnswer } from "../work/record-answers";
import { readSavedAnswer } from "../work/saved-answer";
import { toJson } from "../work/to-json";
import { askAboutStudent } from "./ask-about-student";
import { listNamesAround, takeNamesOut } from "./names-around";
import { oweWatch, watchWords } from "./watch-words";

type Question = { stepId: string; workId: string };
type Help = "explanation" | "verdict";
type Claimed = { names: string[]; row: WorkAnswer };

async function patchAnswer(
  db: SchoolsDb,
  { answer, patch }: { answer: WorkAnswer; patch: object },
): Promise<void> {
  await db.workAnswer.update({
    data: { answer: toJson({ ...readSavedAnswer(answer.answer), ...patch }) },
    where: { id: answer.id },
  });
}

/** Takes the one question a model gets about an answer. Null when it was already asked, or has no use. */
async function claimHelp({
  help,
  schoolId,
  stepId,
  workId,
}: Question & { help: Help; schoolId: string }): Promise<Claimed | null> {
  return workInSchool(schoolId, async ({ db }) => {
    const held = await holdWork(db, workId);

    const answer = await db.workAnswer.findFirst({
      orderBy: { round: "desc" },
      where: { questionKey: stepId, verdict: help === "verdict" ? "waiting" : "wrong", workId },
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

    if (help === "verdict" && answer.words) {
      await oweWatch(db, { isLookedAtNow: true, now, rowId: answer.id });
    }

    return { names: await listNamesAround(db, held.work.enrollmentId), row: answer };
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
}: Claimed & { step: Parameters<typeof getStepQuestion>[0] }) {
  const asked = `${getStepQuestion(step) ?? ""}\n${getStepSampleAnswer(step) ?? ""}`;
  const ofQuestion = listNamesIn(asked, names);

  const { putBack, texts } = takeNamesOut(
    row.words ? openWords(row.words) : [],
    names.filter((name) => !ofQuestion.has(name)),
  );

  const words = row.words && sealWords(texts);
  return { answer: readLessonAnswer({ ...row, words }).answer, putBack };
}

/**
 * Reads an answer code couldn't judge, if this student's work may be read now. Null leaves it with the
 * teacher, who can always change what the model said.
 */
export function readWaitingAnswer({
  stepId,
  workId,
}: Question): Promise<LessonStepCheckResult | null> {
  return askAboutStudent({
    ask: async ({ schoolId }) => {
      const [claimed, screen] = await Promise.all([
        claimHelp({ help: "verdict", schoolId, stepId, workId }),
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

      // One that fails doesn't cut the other short.
      const [read] = await Promise.all([
        safeAsync(() =>
          gradeLessonAnswer({ answer, lesson: screen.row.lesson, step, useModel: true }),
        ),
        watchWords({ rowId: row.id, schoolId, tries: 0 }),
      ]);

      if (read.error) {
        throw read.error;
      }

      const verdict = putBack(read.data);

      if (!verdict?.checked) {
        return null;
      }

      const isKept = await workInSchool(schoolId, async ({ db, school }) => {
        await holdWork(db, workId);
        const current = await db.workAnswer.findUnique({ where: { id: row.id } });

        // The teacher got to it first, and their word stands.
        if (current?.verdict !== "waiting") {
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

      const { data } = await explainWrongAnswer({
        analytics: { contentScope: "personal" },
        answer: answer && "text" in answer ? answer.text : (picked ?? ""),
        correctAnswer: getStepSampleAnswer(step) ?? "",
        country: null,
        language: lesson.language,
        question: getStepQuestion(step) ?? "",
        targetLanguage: lesson.targetLanguage,
      });

      const explanation = putBack(data.explanation);

      if (explanation) {
        await workInSchool(schoolId, async ({ db }) => {
          await holdWork(db, workId);
          const current = await db.workAnswer.findUniqueOrThrow({ where: { id: row.id } });
          await patchAnswer(db, { answer: current, patch: { explanation } });
        });
      }

      return explanation;
    },
    workId,
  });
}

function readExplanation({
  schoolId,
  stepId,
  workId,
}: Question & { schoolId: string }): Promise<string | null> {
  return workInSchool(schoolId, async ({ db }) => {
    const answer = await db.workAnswer.findFirst({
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
