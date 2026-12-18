"use client";

import { getFromBrowser, sendFromBrowser } from "@/lib/api/browser-api";
import { LESSON_PLAYER_ERROR_CODES } from "@zoonk/core/lesson-player/error-codes";
import {
  type WritingDraftAnswer,
  type WritingStartAnswer,
} from "@zoonk/learn/writing/writing-screen";
import { safeAsync } from "@zoonk/utils/error";
import { httpStatus } from "@zoonk/utils/http-status";
import { getString, isJsonObject } from "@zoonk/utils/json";

const CONFLICT_CODE = "CONFLICT";

/** The answers' checks load with the request, so a page that only links to writing doesn't carry them. */
function loadWritingContract() {
  return safeAsync(() => import("@zoonk/core/exams/essays/writing-contract"));
}

function essayPath(blockId: string, rest: string) {
  return `/v1/essays/${encodeURIComponent(blockId)}/${rest}` as const;
}

/** The block's latest graded answer, for a rewrite whose answer was rewritten elsewhere since. */
async function readMovedRewrite({
  blockId,
  previousAttemptId,
}: {
  blockId: string;
  previousAttemptId: string;
}): Promise<WritingStartAnswer> {
  const [response, { data: schemas }] = await Promise.all([
    getFromBrowser(`/v1/essays/${encodeURIComponent(blockId)}`),
    safeAsync(() => import("@zoonk/core/exams/essays/essay-contract")),
  ]);

  const body: unknown = await response?.json().catch(() => null);
  const drafts = isJsonObject(body) && Array.isArray(body.drafts) ? body.drafts : [];
  const latest = schemas?.essayDraftSchema.safeParse(drafts[0]).data;

  return latest && latest.attemptId !== previousAttemptId
    ? { latest, status: "moved" }
    : { status: "failed" };
}

/** A start is the learner's tap: it admits the grading, or answers with the run writing the question. */
export async function startWritingFromBrowser({
  blockId,
  previousAttemptId,
}: {
  blockId: string;
  previousAttemptId?: string;
}): Promise<WritingStartAnswer | "notWriting"> {
  const contract = loadWritingContract();

  const response = await sendFromBrowser({
    body: previousAttemptId ? { previousAttemptId } : {},
    method: "POST",
    path: essayPath(blockId, "starts"),
  });

  if (!response) {
    return { status: "failed" };
  }

  const body: unknown = await response.json().catch(() => null);
  const code = isJsonObject(body) ? getString(body.error, "code") : null;

  if (code === LESSON_PLAYER_ERROR_CODES.signUpRequired) {
    return { status: "signUpRequired" };
  }

  // A first start's plain conflict: the exam's notice was read again and its task is gone. A
  // rewrite's: its answer was rewritten and graded elsewhere since.
  if (response.status === httpStatus.conflict && code === CONFLICT_CODE) {
    return previousAttemptId
      ? readMovedRewrite({ blockId, previousAttemptId })
      : { status: "taskRemoved" };
  }

  const { data: schemas } = await contract;
  const parsed = schemas?.writingStartSchema.safeParse(body);

  if (!parsed?.success) {
    // An essay from before written prompts has no start: its page opens as it always did.
    return response.status === httpStatus.notFound ? "notWriting" : { status: "failed" };
  }

  return parsed.data.status === "writing"
    ? { generationId: parsed.data.runId, status: "writing" }
    : parsed.data;
}

export async function saveWritingDraftFromBrowser({
  blockId,
  draft,
  keepalive,
}: {
  blockId: string;
  draft: { admissionId: string; revision: number; text: string };
  keepalive: boolean;
}): Promise<WritingDraftAnswer> {
  const contract = loadWritingContract();

  const response = await sendFromBrowser({
    body: draft,
    keepalive,
    method: "PUT",
    path: essayPath(blockId, "draft"),
  });

  if (!response) {
    return { status: "failed" };
  }

  const body: unknown = await response.json().catch(() => null);
  const { data: schemas } = await contract;
  const saved = schemas?.writingDraftSchema.safeParse(body);

  if (!saved?.success) {
    return { status: response.status === httpStatus.conflict ? "closed" : "failed" };
  }

  return { draft: saved.data, status: response.ok ? "saved" : "conflict" };
}

/** A written task the learner asked for: its block, then its start, as the tap's one request chain. */
export async function writeNowFromBrowser({
  goalId,
  taskKey,
}: {
  goalId: string;
  taskKey?: string;
}): Promise<{ answer: WritingStartAnswer; blockId: string } | null> {
  const created = await sendFromBrowser({
    body: taskKey ? { taskKey } : {},
    method: "POST",
    path: `/v1/goals/${encodeURIComponent(goalId)}/writing-blocks`,
  });

  const body: unknown = await created?.json().catch(() => null);
  const blockId = created?.ok ? getString(body, "blockId") : null;

  if (!blockId) {
    return null;
  }

  const answer = await startWritingFromBrowser({ blockId });
  return { answer: answer === "notWriting" ? { status: "failed" } : answer, blockId };
}
