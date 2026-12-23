import "server-only";
import { type Attempt, type Mistake } from "@zoonk/db";
import { z } from "zod";
import { runAnswerGrade } from "../../learner/_utils/run-answer-grade";
import { gradeTypedItemAnswer } from "../../learner/_utils/typed-grading";
import { readRecordedAnswer } from "../../sessions/_utils/session-items";
import { type MistakePracticeAnswerResult } from "../answer-mistake-practice";
import { type MistakePracticeAnswerInput } from "../contract";
import { applyDrillRules } from "../drill-answer";
import { type MistakeDrillKind } from "../mistake-drills";
import { getAnsweredShowing, getPracticeAnswerKeys, gradeMistakeItem } from "../mistake-item";
import { type MistakeReplay } from "../mistake-replay";
import { cachedGradeDuration } from "./cached-grade-duration";
import { recordPracticeAnswerFeedback } from "./practice-feedback";

const typedVerdictSchema = z.object({ feedback: z.string().nullable(), isCorrect: z.boolean() });

export async function answerItemMistake({
  goalId,
  input,
  mistake,
  replay,
  userId,
  attemptId,
  saved,
  kind,
  timeZone,
}: {
  goalId?: string;
  input: Extract<MistakePracticeAnswerInput, { itemId: string }>;
  mistake: Mistake;
  replay: Extract<MistakeReplay, { kind: "item" }>;
  userId: string;
  attemptId: string;
  saved: Attempt | null;
  kind: MistakeDrillKind;
  timeZone: string;
}): Promise<MistakePracticeAnswerResult> {
  const { item } = replay;
  const answer = saved ? (readRecordedAnswer(saved.answer) ?? input.answer) : input.answer;

  const showing = saved ? getAnsweredShowing({ answer: saved.answer, mistake }) : input.showing;
  const graded = gradeMistakeItem({ answer, replay, showing });
  const model = item.format === "typed" && "text" in answer && !graded.isCorrect;

  if (model && !input.attemptId) {
    return { status: "invalidItem" };
  }

  const checked =
    model && item.format === "typed" && "text" in answer
      ? await runAnswerGrade({
          attemptId,
          grade: async () => ({
            result: {
              durationMs: input.durationMs,
              text: answer.text,
              verdict: saved
                ? { feedback: null, isCorrect: saved.isCorrect }
                : await gradeTypedItemAnswer({
                    claimId: attemptId,
                    item,
                    practicedLanguage: null,
                    subject: { goalId },
                    text: answer.text,
                    userId,
                  }),
            },
          }),
          questionId: item.id,
          userId,
        })
      : {
          result: {
            verdict: {
              feedback: graded.explanation,
              isCorrect: graded.isCorrect || graded.correction !== undefined,
            },
          },
          status: "ready" as const,
        };

  if (checked.status !== "ready") {
    return checked;
  }

  const verdict = typedVerdictSchema.parse(checked.result.verdict);

  const text =
    "text" in checked.result && typeof checked.result.text === "string"
      ? checked.result.text
      : null;

  const canonical =
    item.format === "typed" && text !== null
      ? gradeMistakeItem({ answer: { text }, replay, showing })
      : graded;

  const durationMs = cachedGradeDuration({ fallback: input.durationMs, result: checked.result });

  const drilled = applyDrillRules({
    dontKnow: "dontKnow" in answer,
    drill: { kind },
    isCorrect: verdict.isCorrect,
    misconception: graded.snapshot.misconception ?? null,
  });

  const feedback = {
    correctAnswer: graded.correctAnswer,
    ...(graded.formattedAnswer && { formattedAnswer: graded.formattedAnswer }),
    explanation: verdict.feedback,
    lessonResult: null,
    trap: drilled.trap,
    workedSteps: graded.workedSteps,
  };

  return recordPracticeAnswerFeedback({
    answer: {
      answer: {
        ...canonical.recorded,
        ...getPracticeAnswerKeys({ feedback, mistake, run: input.run, showing }),
      },
      attemptId,
      graded: { durationMs, isCorrect: drilled.isCorrect, score: graded.correction },
      itemId: mistake.itemId,
      language: replay.item.language,
      mistake: {
        questionText: graded.snapshot.question,
        snapshot: { ...canonical.snapshot, explanation: verdict.feedback },
      },
      practiceQuestion: { id: replay.item.id, kind: "item" },
      skillId: mistake.skillId,
      timeZone,
      userId,
    },
    feedback,
    input,
    mistakeId: mistake.id,
    run: input.run && { ...input.run, goalId },
    saved,
  });
}
