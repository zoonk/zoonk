import "server-only";
import { type TransactionClient, matching, tables } from "@zoonk/db";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type EntitlementViewer, getEntitlementViewerFor } from "./_utils/entitlement-viewer";
import { claimUsageInWrite } from "./claim-usage";
import { type RefusedUsage } from "./contract";
import { QUESTION_COST_MICROS, RECORDING_COST_MICROS } from "./limits";

type QuestionWriting = {
  goalId: string;
  questions: number;
  recordings?: number;
  /** What it writes, so requests for the same questions share one claim while a run writes them. */
  targetId: string;
};

/** The claim a run carries, to end it with `settleQuestionWriting`. */
export type QuestionWritingClaim = { targetId: string; usageId: string; userId: string };

type QuestionWritingAdmission =
  | { claim: QuestionWritingClaim; holdId?: string; recorded: boolean; status: "allowed" }
  | { decision: RefusedUsage; status: "refused" }
  | { status: "unauthorized" };

/**
 * Claims one use of small AI help at what writing the questions costs. A run asked for after the
 * last one ended pays again, without another use.
 */
export async function claimQuestionWritingInWrite({
  goalId,
  questions,
  recordings = 0,
  targetId,
  transaction,
  viewer,
}: QuestionWriting & {
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<QuestionWritingAdmission> {
  const costMicros = questions * QUESTION_COST_MICROS + recordings * RECORDING_COST_MICROS;

  const { decision, recorded, recordId } = await claimUsageInWrite({
    costMicros,
    kind: "assist",
    paysEachRun: true,
    runCostMicros: costMicros,
    subject: { goalId },
    targetId,
    transaction,
    viewer,
  });

  if (decision.status === "unauthorized") {
    return decision;
  }

  if (decision.status !== "allowed") {
    return { decision, status: "refused" };
  }

  if (!recordId) {
    throw new Error("Missing question writing admission");
  }

  return {
    claim: { targetId, usageId: recordId, userId: viewer.userId },
    holdId: decision.holdId,
    recorded,
    status: "allowed",
  };
}

/** Internal, for workflows: `userId` must come from the learner's own write. */
export async function claimQuestionWritingFor({
  userId,
  ...writing
}: QuestionWriting & { userId: string }): Promise<QuestionWritingAdmission> {
  const admission = await writeLearnerChange<QuestionWritingAdmission>({ userId }, async (tx) => {
    const viewer = await getEntitlementViewerFor(userId, tx);

    if (!viewer) {
      return unchanged({ status: "unauthorized" });
    }

    const claimed = await claimQuestionWritingInWrite({ ...writing, transaction: tx, viewer });
    return claimed.status === "allowed" && claimed.recorded ? claimed : unchanged(claimed);
  });

  if (admission.status === "allowed" && admission.recorded) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }

  return admission;
}

/**
 * The run ended. A first run that saved nothing returns its use, and what it spent stays spent.
 * False when an earlier call already ended it.
 */
export async function settleQuestionWritingInWrite(
  tx: TransactionClient,
  { targetId, usageId, userId, written }: QuestionWritingClaim & { written: boolean },
): Promise<boolean> {
  const running = { countedAt: { isNull: true }, kind: "assist", targetId, userId } as const;

  if (!written) {
    const released = await tx
      .update(tables.usageRecords)
      .set({ releasedAt: new Date(), targetId: usageId })
      .where(matching.usageRecords({ ...running, id: usageId, releasedAt: { isNull: true } }));

    if (released.rowCount) {
      return true;
    }
  }

  const ended = await tx
    .update(tables.usageRecords)
    .set({ countedAt: new Date() })
    .where(matching.usageRecords(running));

  return Boolean(ended.rowCount);
}

export async function settleQuestionWriting(
  input: QuestionWritingClaim & { written: boolean },
): Promise<void> {
  const { userId } = input;

  const settled = await writeLearnerChange({ userId }, async (tx) =>
    (await settleQuestionWritingInWrite(tx, input)) ? true : unchanged(false),
  );

  if (settled && !input.written) {
    revalidateCacheTags([getAllowanceCacheTag(userId)]);
  }
}
