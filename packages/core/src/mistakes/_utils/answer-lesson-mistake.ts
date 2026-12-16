import "server-only";
import { type Attempt, type Mistake } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { inLearnerScript } from "../../language/reading-script/_utils/learner-script";
import { claimModelGrade } from "../../learner/_utils/model-grading";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { unchanged, writeLearnerChange } from "../../learner/_utils/write-learner-change";
import { NOT_CHECKED, toCheckResult } from "../../lesson-player/_utils/check-results";
import {
  type LessonAnswerVerdict,
  gradeLessonAnswer,
} from "../../lesson-player/_utils/grade-lesson-answer";
import { resolveMeasuredOutput } from "../../lesson-player/_utils/resolve-measured-output";
import { getStepQuestion } from "../../lesson-player/_utils/step-question";
import { getStepSampleAnswer } from "../../lesson-player/_utils/step-sample-answer";
import { toStoredAnswer } from "../../lesson-player/_utils/stored-answer";
import { lessonStepAnswerSchema, lessonStepCheckResultSchema } from "../../lesson-player/contract";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { getActivityExpected } from "../../library/activities/activity-expected";
import { NOTHING_REACHED } from "../../sessions/reached";
import { type MistakePracticeAnswerResult } from "../answer-mistake-practice";
import { type MistakePracticeAnswerInput } from "../contract";
import { applyDrillRules } from "../drill-answer";
import { type MistakeDrillKind } from "../mistake-drills";
import { getPracticeAnswerKeys } from "../mistake-item";
import { type MistakeReplay } from "../mistake-replay";
import { readMistakeSnapshot } from "../mistake-snapshot";
import { cachedGradeDuration } from "./cached-grade-duration";
import { mistakeLearnerText } from "./mistake-script";
import { addUncheckedBlockMistakes } from "./practice-block";
import { recordPracticeAnswerFeedback } from "./practice-feedback";
import { recordRoundStep } from "./practice-round";
import { readSavedPracticeAnswer } from "./saved-practice-answer";

const lessonAnswerVerdictSchema = lessonStepCheckResultSchema
  .omit({ savedMistake: true })
  .extend({ answerText: z.string().nullable() });

function skippedAnswer(step: PlayableLibraryStep, snapshot: unknown): LessonAnswerVerdict {
  const saved = readMistakeSnapshot(snapshot);
  const check = step.kind === "activity" ? step.content.check : null;
  const choice = check?.kind === "choice" ? check : null;
  const options = step.kind === "check" ? step.content.options : choice?.options;
  const right = options?.find((option) => option.isCorrect);
  const explanation = check && check.kind !== "choice" ? check.explanation : right?.reason;

  return {
    ...NOT_CHECKED,
    correctAnswer:
      right?.text ?? getStepSampleAnswer(step, saved.format) ?? saved.correctAnswer ?? null,
    expected: step.kind === "activity" ? getActivityExpected(step.content) : null,
    feedback: explanation ?? null,
  };
}

type LessonPracticeAnswer = Extract<MistakePracticeAnswerInput, { stepId: string }>["answer"];

function usesModel({
  answer,
  step,
}: {
  answer: LessonPracticeAnswer;
  step: PlayableLibraryStep;
}): boolean {
  return step.kind === "typedAnswer" && "kind" in answer && answer.kind === "typedAnswer";
}

function recordedLessonAnswer({
  answer,
  verdict,
}: {
  answer: LessonPracticeAnswer;
  verdict: LessonAnswerVerdict;
}): LessonPracticeAnswer {
  return "kind" in answer && answer.kind === "typedAnswer" && verdict.answerText !== null
    ? { kind: "typedAnswer", text: verdict.answerText }
    : answer;
}

/** Past the grading cap, a typed answer that isn't an exact match is neither fixed nor saved. */
async function answerUnchecked({
  input,
  mistake,
  userId,
  verdict,
}: {
  input: Extract<MistakePracticeAnswerInput, { stepId: string }>;
  mistake: Mistake;
  userId: string;
  verdict: LessonAnswerVerdict;
}): Promise<MistakePracticeAnswerResult> {
  if (input.run?.roundId || input.run?.blockId) {
    const recorded = await writeLearnerChange({ userId }, async (tx) => {
      if (
        !(await recordRoundStep(tx, {
          answerId: null,
          mistakeId: mistake.id,
          run: input.run,
          userId,
        }))
      ) {
        return unchanged(false);
      }

      if (input.run?.blockId) {
        await addUncheckedBlockMistakes(tx, {
          blockId: input.run.blockId,
          mistakeIds: [mistake.id],
          userId,
        });
      }

      return true;
    });

    if (!recorded) {
      return { status: "invalidItem" };
    }
  }

  return {
    feedback: {
      answerId: null,
      correctAnswer: null,
      explanation: verdict.feedback,
      fixed: false,
      fixedMistakeIds: [],
      isCorrect: false,
      lessonResult: toCheckResult({ savedMistake: false, verdict }),
      mistakeStatus: mistake.status,
      reached: NOTHING_REACHED,
      requiresLaterDay: false,
      trap: null,
      workedSteps: [],
    },
    status: "ready",
  };
}

async function resolvePracticeAnswer({
  input,
  language,
  saved,
  step,
  userId,
}: {
  input: Extract<MistakePracticeAnswerInput, { stepId: string }>;
  language: string | null;
  saved: Attempt | null;
  step: PlayableLibraryStep;
  userId: string;
}): Promise<LessonPracticeAnswer | null> {
  if (saved) {
    return z
      .union([lessonStepAnswerSchema, z.object({ dontKnow: z.literal(true) }).strict()])
      .parse(readSavedPracticeAnswer(saved.answer));
  }

  if ("dontKnow" in input.answer) {
    return input.answer;
  }

  const answer = toStoredAnswer({ answer: input.answer, language, step });
  return resolveMeasuredOutput({ answer, step, userId });
}

type LessonMistakeAnswer = {
  input: Extract<MistakePracticeAnswerInput, { stepId: string }>;
  mistake: Mistake;
  replay: Extract<MistakeReplay, { kind: "lesson" }>;
  userId: string;
  attemptId: string;
  saved: Attempt | null;
  kind: MistakeDrillKind;
  timeZone: string;
};

/** Graded and saved in the lesson's stored script; the learner reads the result in theirs. */
export async function answerLessonMistake(
  params: LessonMistakeAnswer,
): Promise<MistakePracticeAnswerResult> {
  return inLearnerScript(await answerStoredLessonMistake(params), {
    fresh: true,
    language: params.replay.lesson.targetLanguage,
    learnerText: mistakeLearnerText,
    userId: params.userId,
  });
}

async function answerStoredLessonMistake({
  input,
  mistake,
  replay,
  userId,
  attemptId,
  saved,
  kind,
  timeZone,
}: LessonMistakeAnswer): Promise<MistakePracticeAnswerResult> {
  const { lesson } = replay;

  const answer = await resolvePracticeAnswer({
    input,
    language: lesson.targetLanguage,
    saved,
    step: lesson.step,
    userId,
  });

  if (!answer) {
    return { status: "invalidItem" };
  }

  const grade = async (useModel: boolean) =>
    "dontKnow" in answer
      ? skippedAnswer(lesson.step, mistake.snapshot)
      : gradeLessonAnswer({
          answer,
          lesson,
          savedIsCorrect: saved?.isCorrect,
          step: lesson.step,
          useModel,
          userId,
        });

  const unknown = "dontKnow" in answer;
  const model = usesModel({ answer, step: lesson.step });

  const graded = model
    ? await runAnswerGrade({
        acceptsSaved: (result) => isJsonObject(result.verdict) && result.verdict.checked === true,
        attemptId,
        grade: async () => ({
          result: {
            durationMs: input.durationMs,
            verdict: await grade(
              !saved &&
                (await claimModelGrade({
                  id: attemptId,
                  question: { stepId: lesson.step.id },
                  userId,
                })),
            ),
          },
        }),
        questionId: lesson.step.id,
        userId,
      })
    : { result: { verdict: await grade(false) }, status: "ready" as const };

  if (graded.status !== "ready") {
    return graded;
  }

  const verdict = graded.result.verdict
    ? lessonAnswerVerdictSchema.parse(graded.result.verdict)
    : null;

  if (!verdict) {
    return { status: "invalidItem" };
  }

  if (!verdict.checked && !unknown && !saved) {
    return answerUnchecked({ input, mistake, userId, verdict });
  }

  const canonicalAnswer = recordedLessonAnswer({ answer, verdict });
  const durationMs = cachedGradeDuration({ fallback: input.durationMs, result: graded.result });

  const drilled = applyDrillRules({
    dontKnow: unknown,
    drill: { kind },
    isCorrect: saved?.isCorrect ?? verdict.isCorrect,
    misconception: null,
  });

  const isCorrect = saved?.isCorrect ?? drilled.isCorrect;

  const lessonResult = toCheckResult({
    savedMistake: !unknown && !isCorrect,
    verdict: {
      ...verdict,
      checked: !unknown,
      correctAnswer: isCorrect ? null : verdict.correctAnswer,
      isCorrect,
    },
  });

  const feedback = {
    correctAnswer: null,
    explanation: verdict.feedback,
    lessonResult,
    trap: drilled.trap,
    workedSteps: [],
  };

  return recordPracticeAnswerFeedback({
    answer: {
      answer: {
        ...canonicalAnswer,
        ...getPracticeAnswerKeys({ feedback, mistake, run: input.run }),
      },
      attemptId,
      graded: { durationMs, isCorrect: drilled.isCorrect, score: verdict.score },
      language: lesson.language,
      mistake: {
        questionText:
          getStepQuestion(lesson.step) ?? readMistakeSnapshot(mistake.snapshot).question,
        snapshot: {
          ...readMistakeSnapshot(mistake.snapshot),
          answer: verdict.answerText,
          correctAnswer: verdict.correctAnswer,
          explanation: verdict.feedback,
          replay,
        },
      },
      practiceQuestion: { id: lesson.step.id, kind: "lesson" },
      skillId: mistake.skillId,
      stepId: mistake.stepId,
      targetLanguage: lesson.targetLanguage,
      timeZone,
      userId,
    },
    feedback,
    input,
    mistakeId: mistake.id,
    run: input.run,
    saved,
  });
}
