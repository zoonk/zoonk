import { type Attempt, prisma } from "@zoonk/db";
import "server-only";
import { findSavedAttempt } from "../../learner/_utils/answer-once";
import { getStudyTimeZone } from "../../learner/_utils/goal-time-zone";
import { ensureGoalExamWords } from "../../library/exams/words/ensure-exam-words";
import { getBlockElapsedMs } from "../../sessions/_utils/block-timing";
import { readBlockPayload } from "../../sessions/block-payload";
import { readEssayDraft } from "./_utils/essay-drafts";
import { claimEssayGrades, releaseEssayGradeClaims } from "./_utils/essay-grade-claims";
import {
  type EssayGradeConditions,
  gradeWriting,
  loadPromptTask,
  recordEssayGrade,
} from "./_utils/grade-essay-answer";
import { findOwnedEssay } from "./_utils/owned-essay";
import { getWritingAttemptId } from "./_utils/writing-attempt-id";
import { type EssayDraft, type EssaySubmissionInput } from "./essay-contract";
import { getWritingAdmissionId } from "./writing-admission";
import { writtenAnswerSchema } from "./writing-contract";

export type SubmitEssayResult =
  | { draft: EssayDraft; status: "writingGraded" }
  | { status: "blockNotActive" | "notFound" | "unauthorized" };

/** The saved answer of this submission: the text sent first and its grade, even when a retry sends later edits. */
function replaySaved(saved: Pick<Attempt, "answer" | "answeredAt" | "id">): SubmitEssayResult {
  const draft = readEssayDraft(saved);
  return draft ? { draft, status: "writingGraded" } : { status: "notFound" };
}

export async function submitEssay({
  blockId,
  input,
}: {
  blockId: string;
  input: EssaySubmissionInput;
}): Promise<SubmitEssayResult> {
  const found = await findOwnedEssay(blockId);

  if (found.status !== "ready") {
    return found;
  }

  const { owned } = found;
  const { block, goal, item, sessionId, userId } = owned;
  const admissionId = input.admissionId;

  if (!admissionId) {
    return { status: "blockNotActive" };
  }

  const attemptId = getWritingAttemptId({ admissionId, itemId: item.id });
  const saved = await findSavedAttempt({ attemptId, userId });

  if (saved) {
    return saved.studySessionId === sessionId ? replaySaved(saved) : { status: "notFound" };
  }

  if (readBlockPayload(block).writing?.admissionId !== admissionId) {
    return { status: "blockNotActive" };
  }

  const timeZone = await getStudyTimeZone({ goal, timeZone: input.timeZone });

  const rewrite = admissionId !== getWritingAdmissionId({ blockId: block.id });
  const completedRewrite = rewrite && block.status === "completed";

  if (!completedRewrite && block.status !== "active") {
    return { status: "blockNotActive" };
  }

  const [claim] = await claimEssayGrades({ admissionId, attemptIds: [attemptId], userId });

  if (claim?.status === "saved") {
    return replaySaved(claim.saved);
  }

  if (claim?.status !== "claimed") {
    return { status: "notFound" };
  }

  try {
    return await gradeAdmittedEssay({
      conditions: {
        admissionId,
        origin: "block",
        timed: false,
        version: rewrite ? "rewrite" : "firstDraft",
      },
      input,
      owned,
      timeZone,
    });
  } finally {
    await releaseEssayGradeClaims([claim]);
  }
}

async function gradeAdmittedEssay({
  conditions,
  input,
  owned,
  timeZone,
}: {
  conditions: EssayGradeConditions;
  input: EssaySubmissionInput;
  owned: Extract<Awaited<ReturnType<typeof findOwnedEssay>>, { status: "ready" }>["owned"];
  timeZone: string;
}): Promise<SubmitEssayResult> {
  let current = owned;

  if (owned.item.examBlueprintId) {
    await ensureGoalExamWords(owned.item);
    const latest = await findOwnedEssay(owned.block.id);

    if (latest.status !== "ready") {
      return latest;
    }

    current = latest.owned;
  }

  const { block, content, item, sessionId, userId } = current;

  const earlier = await prisma.attempt.findFirst({
    orderBy: { answeredAt: "desc" },
    select: { answer: true },
    where: { itemId: item.id, studySessionId: sessionId, userId },
  });

  const text = input.text;
  const task = await loadPromptTask(item, content.writing.taskKey);

  const grade = await gradeWriting({
    analytics: { contentScope: "personal", distinctId: userId, goalId: owned.goal?.id },
    content,
    language: item.language,
    previous: writtenAnswerSchema.safeParse(earlier?.answer).data?.grade ?? null,
    text,
  });

  const recorded = await recordEssayGrade({
    activeBlockId: block.id,
    conditions,
    durationMs: Math.min(input.durationMs, getBlockElapsedMs({ block, now: new Date() })),
    grade,
    item,
    studySessionId: sessionId,
    task,
    text,
    timeZone,
    userId,
  });

  if (recorded.status === "refused") {
    return { status: recorded.refusal };
  }

  return replaySaved(recorded.status === "saved" ? recorded.saved : recorded.recorded.attempt);
}
