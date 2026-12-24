import "server-only";
import { and, prisma } from "@zoonk/db";
import { after } from "next/server";
import { trackLearnerEvents } from "../../analytics/track-learner-event";
import { getAnswerTimeZone } from "../../learner/_utils/owned-goal";
import { type LearnerAnswer } from "../../learner/record-learner-answer";
import {
  type BlockSayIt,
  type SayItLesson,
  readBlockPayload,
  readSayItLesson,
} from "../block-payload";
import { type SayItListeningReason } from "../say-it-contract";
import { type StudySessionRow, findOwnedStudyBlock } from "./study-session-access";

export type FoundSayIt = {
  block: { id: string; kind: "practice" | "review"; status: string };
  lesson: SayItLesson;
  sayIt: BlockSayIt;
  session: StudySessionRow;
  status: "ready";
  timeZone: string;
  userId: string;
};

export async function findSayIt({
  blockId,
  sessionId,
  stepId,
  timeZone,
}: {
  blockId?: string;
  sessionId?: string;
  stepId: string;
  timeZone?: string;
}): Promise<FoundSayIt | { status: "notFound" | "unauthorized" }> {
  if (!blockId || !sessionId) {
    return { status: "notFound" };
  }

  const owned = await findOwnedStudyBlock({ blockId, sessionId });

  if (owned.status !== "ready") {
    return owned;
  }

  const { block, session, userId } = owned;
  const { sayIt } = readBlockPayload(block);
  const lesson = sayIt ? readSayItLesson(sayIt) : null;

  if (
    !lesson ||
    !sayIt ||
    lesson.step.id !== stepId ||
    (block.kind !== "practice" && block.kind !== "review")
  ) {
    return { status: "notFound" };
  }

  if (
    !sayIt.attemptId &&
    (await prisma.orm.public.Attempt.where((row) =>
      and(
        row.fromLesson.eq(false),
        row.itemId.in(sayIt.replacesItemIds),
        row.studySessionId.eq(session.id),
        row.userId.eq(userId),
      ),
    ).first())
  ) {
    return { status: "notFound" };
  }

  return {
    block: { id: block.id, kind: block.kind, status: block.status },
    lesson,
    sayIt,
    session,
    status: "ready",
    timeZone: getAnswerTimeZone({ goal: session.goal, timeZone }),
    userId,
  };
}

export function trackSayIt({
  found,
  outcome = "saved",
  ...answer
}: {
  charged: boolean;
  fallback: SayItListeningReason | null;
  found: FoundSayIt;
  isCorrect: boolean | null;
  outcome?: "saved" | "noSpeech" | "missedStart" | "slowDown" | "superseded" | "failed";
  mode: "listening" | "spoken";
}) {
  after(() =>
    trackLearnerEvents({
      events: [
        {
          name: "Say It Answered",
          properties: {
            assessment_status: outcome,
            block_kind: found.block.kind,
            charged: answer.charged,
            fallback_reason: answer.fallback,
            is_correct: answer.isCorrect,
            mode: answer.mode,
            session_id: found.session.id,
            source: found.sayIt.source,
          },
        },
      ],
      goalId: found.session.goalId,
      userId: found.userId,
    }),
  );
}

export function toSayItAnswer({
  answer,
  attemptId,
  found,
  graded,
}: {
  answer: LearnerAnswer["answer"];
  attemptId: string;
  found: FoundSayIt;
  graded: { durationMs: number; isCorrect: boolean; score?: number } & {
    answerText: string | null;
    explanation: string | null;
  };
}): LearnerAnswer & { studySessionId: string } {
  const { lesson, sayIt, session, timeZone, userId } = found;
  const { content } = lesson.step;
  const question = `${content.prompt}\n${content.targetText}`;

  return {
    answer,
    attemptId,
    evidence: "independent",
    graded: { durationMs: graded.durationMs, isCorrect: graded.isCorrect, score: graded.score },
    language: lesson.language,
    mistake: {
      questionText: question,
      snapshot: {
        answer: graded.answerText,
        correctAnswer: content.targetText,
        explanation: graded.explanation,
        format: "spoken",
        question,
        replay: { kind: "lesson", lesson },
      },
    },
    purpose: "learning",
    skillId: sayIt.skillId,
    stepId: lesson.step.id,
    studySessionId: session.id,
    targetLanguage: lesson.targetLanguage,
    timeZone,
    userId,
  };
}
