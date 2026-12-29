import "server-only";
import { inLearnerScript } from "../language/reading-script/_utils/learner-script";
import { NOT_CHECKED, toCheckResult } from "../lesson-player/_utils/check-results";
import { type LessonAnswerVerdict } from "../lesson-player/_utils/grade-lesson-answer";
import { gradeScreenOnce } from "../lesson-player/_utils/grade-screen-once";
import { toReturningAnswer } from "../lesson-player/_utils/returning-answer";
import { getStepSampleAnswer } from "../lesson-player/_utils/step-sample-answer";
import { toStoredAnswer } from "../lesson-player/_utils/stored-answer";
import { type LessonStepCheckResult } from "../lesson-player/contract";
import { type PlayableLibraryStep } from "../lesson-player/playable-lesson";
import { type FoundBlockScreen, findBlockScreen } from "./_utils/block-screens";
import { recordSessionAttempt } from "./_utils/record-session-attempt";
import { type BlockScreenAnswerInput } from "./block-screen-contract";

export type BlockScreenAnswerResult =
  | { result: LessonStepCheckResult; status: "ready" }
  | {
      status:
        | "alreadyAnswered"
        | "blockNotActive"
        | "invalidItem"
        | "notFound"
        | "retryable"
        | "unauthorized";
    };

function revealAnswer(step: PlayableLibraryStep): LessonAnswerVerdict {
  return { ...NOT_CHECKED, checked: true, correctAnswer: getStepSampleAnswer(step) };
}

async function gradeScreen({
  found: { screen, session, userId },
  input: { answer, durationMs, itemId },
}: {
  found: FoundBlockScreen;
  input: BlockScreenAnswerInput;
}) {
  const { lesson } = screen;
  const { step, targetLanguage } = lesson;

  return "dontKnow" in answer
    ? { grade: { answer, durationMs, verdict: revealAnswer(step) }, status: "ready" as const }
    : gradeScreenOnce({
        answer: toStoredAnswer({ answer, language: targetLanguage, step }),
        attemptId: itemId,
        durationMs,
        lesson,
        step,
        subject: { goalId: session.goalId },
        userId,
      });
}

/**
 * Answers a question of the block on the lesson screen that takes its place, once: the answer is
 * the question's own, so a block opened on an app that can't show the screen goes on from there.
 * One nobody could check leaves the question unanswered.
 */
export async function answerBlockScreen({
  blockId,
  input,
  sessionId,
}: {
  blockId: string;
  input: BlockScreenAnswerInput;
  sessionId: string;
}): Promise<BlockScreenAnswerResult> {
  const receivedAt = new Date();

  const found = await findBlockScreen({
    blockId,
    isAsked: (screen) => screen.itemId === input.itemId,
    sessionId,
    timeZone: input.timeZone,
  });

  if (found.status !== "ready") {
    return found;
  }

  if (!found.isActive) {
    return { status: "blockNotActive" };
  }

  const graded = await gradeScreen({ found, input });

  if (graded.status !== "ready") {
    return { status: graded.status === "retryable" ? "retryable" : "invalidItem" };
  }

  const { itemId, lesson, skillId } = found.screen;
  const { answer, durationMs, verdict } = graded.grade;
  const { session, timeZone, userId } = found;

  const returning = await toReturningAnswer({
    answer,
    attemptId: itemId,
    broughtBackBy: blockId,
    durationMs,
    learner: { userId },
    receivedAt,
    replay: lesson,
    skillId,
    timeZone,
    usedHelp: input.usedHelp,
    verdict,
  });

  const recorded =
    returning &&
    (await recordSessionAttempt({
      blockId,
      input: { ...returning, itemId, studySessionId: session.id },
    }));

  if (recorded && recorded.status !== "ready") {
    return recorded;
  }

  const savedMistake = Boolean(recorded?.recorded.mistake);
  const result = toCheckResult({ savedMistake, verdict });

  return {
    result: await inLearnerScript(result, {
      fresh: true,
      language: lesson.targetLanguage,
      learnerText: ["wrong"],
      userId,
    }),
    status: "ready",
  };
}
