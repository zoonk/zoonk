import "server-only";
import { explainWrongAnswer } from "@zoonk/ai/tasks/grading/explain-wrong-answer";
import { type WorkAnswer } from "@zoonk/db";
import { toCheckResult } from "../../lesson-player/_utils/check-results";
import { gradeLessonAnswer } from "../../lesson-player/_utils/grade-lesson-answer";
import { getStepQuestion } from "../../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../../lesson-player/_utils/step-sample-answer";
import { type LessonStepCheckResult } from "../../lesson-player/contract";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { loadScreen } from "../work/answer-lesson";
import { holdWork } from "../work/hold-work";
import { readLessonAnswer } from "../work/lesson-answers";
import { decideAnswer } from "../work/record-answers";
import { readSavedAnswer } from "../work/saved-answer";
import { toJson } from "../work/to-json";
import { askAboutStudent } from "./ask-about-student";
import { watchWords } from "./watch-words";

type Question = { stepId: string; workId: string };
type Help = "explanation" | "verdict";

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
}: Question & { help: Help; schoolId: string }): Promise<WorkAnswer | null> {
  return workInSchool(schoolId, async ({ db }) => {
    await holdWork(db, workId);

    const answer = await db.workAnswer.findFirst({
      orderBy: { round: "desc" },
      where: { questionKey: stepId, verdict: help === "verdict" ? "waiting" : "wrong", workId },
    });

    const { modelAskedAt } = answer ? readSavedAnswer(answer.answer) : {};

    if (!answer || modelAskedAt?.[help]) {
      return null;
    }

    await patchAnswer(db, {
      answer,
      patch: { modelAskedAt: { ...modelAskedAt, [help]: new Date().toISOString() } },
    });

    return answer;
  });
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
      const [row, screen] = await Promise.all([
        claimHelp({ help: "verdict", schoolId, stepId, workId }),
        loadScreen(stepId),
      ]);

      const { answer } = row ? readLessonAnswer(row) : { answer: null };

      if (!row || !answer || !screen || !("step" in screen.loaded)) {
        return null;
      }

      const { step } = screen.loaded;

      const [verdict] = await Promise.all([
        gradeLessonAnswer({ answer, lesson: screen.row.lesson, step, useModel: true }),
        watchWords({
          personId: row.personId,
          question: getStepQuestion(step) ?? "",
          schoolId,
          words: row.words,
          writtenIn: { answerId: row.id },
        }),
      ]);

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
      const [row, screen] = await Promise.all([
        claimHelp({ help: "explanation", schoolId, stepId, workId }),
        loadScreen(stepId),
      ]);

      if (!screen || !("step" in screen.loaded)) {
        return null;
      }

      if (!row) {
        return readExplanation({ schoolId, stepId, workId });
      }

      const { answer } = readLessonAnswer(row);
      const { picked } = readSavedAnswer(row.answer);
      const { lesson } = screen.row;
      const { step } = screen.loaded;

      const { data } = await explainWrongAnswer({
        analytics: { contentScope: "personal" },
        answer: answer && "text" in answer ? answer.text : (picked ?? ""),
        correctAnswer: getStepSampleAnswer(step) ?? "",
        country: null,
        language: lesson.language,
        question: getStepQuestion(step) ?? "",
        targetLanguage: lesson.targetLanguage,
      });

      await workInSchool(schoolId, async ({ db }) => {
        await holdWork(db, workId);
        const current = await db.workAnswer.findUniqueOrThrow({ where: { id: row.id } });
        await patchAnswer(db, { answer: current, patch: { explanation: data.explanation } });
      });

      return data.explanation;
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
