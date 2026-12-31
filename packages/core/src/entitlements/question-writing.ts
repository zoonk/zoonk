import "server-only";
import { type TransactionClient, db, matching, tables } from "@zoonk/db";
import { getHashedUuid } from "@zoonk/utils/hashed-uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getAllowanceCacheTag } from "../cache/tags";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { type EntitlementViewer, getEntitlementViewerFor } from "./_utils/entitlement-viewer";
import { claimUsageInWrite } from "./claim-usage";
import { type RefusedUsage, type UsageDecision } from "./contract";
import { QUESTION_COST_MICROS, RECORDING_COST_MICROS } from "./limits";

type QuestionWriting = { goalId: string; questions: number; recordings?: number };

function claimInWrite({
  goalId,
  questions,
  recordings = 0,
  targetId,
  transaction,
  viewer,
}: QuestionWriting & {
  targetId: string;
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}) {
  const costMicros = questions * QUESTION_COST_MICROS + recordings * RECORDING_COST_MICROS;

  return claimUsageInWrite({
    costMicros,
    kind: "assist",
    runCostMicros: costMicros,
    subject: { goalId },
    targetId,
    transaction,
    viewer,
  });
}

/**
 * Whether the run about to be asked for would be refused, so the learner hears it at once. It
 * records nothing: the run that writes the questions claims them.
 */
export async function findQuestionWritingRefusal({
  transaction,
  viewer,
  ...writing
}: QuestionWriting & {
  transaction: TransactionClient;
  viewer: EntitlementViewer;
}): Promise<Exclude<UsageDecision, { status: "allowed" }> | null> {
  const undo = new Error("Only asked");
  const asked: { decision?: UsageDecision } = {};

  await transaction
    .transaction(async (tx) => {
      const { decision } = await claimInWrite({
        ...writing,
        targetId: crypto.randomUUID(),
        transaction: tx,
        viewer,
      });

      asked.decision = decision;
      throw undo;
    })
    .catch((error: unknown) => {
      if (error !== undo) {
        throw error;
      }
    });

  return !asked.decision || asked.decision.status === "allowed" ? null : asked.decision;
}

type RefusedWriting = { decision: RefusedUsage; status: "refused" } | { status: "unauthorized" };

/** `findQuestionWritingRefusal` outside a write. Internal: `userId` comes from the learner's own. */
export function findQuestionWritingRefusalFor({
  userId,
  ...writing
}: QuestionWriting & { userId: string }): Promise<RefusedWriting | null> {
  return writeLearnerChange<RefusedWriting | null>({ userId }, async (transaction) => {
    const viewer = await getEntitlementViewerFor(userId, transaction);

    const refusal = viewer
      ? await findQuestionWritingRefusal({ ...writing, transaction, viewer })
      : ({ status: "unauthorized" } as const);

    return unchanged(
      !refusal || refusal.status === "unauthorized"
        ? refusal
        : { decision: refusal, status: "refused" as const },
    );
  });
}

export type QuestionWritingClaim = { holdId?: string; targetId: string; userId: string };

/**
 * Internal, for the run about to write the questions of a goal, which its caller authorized: one
 * use of small AI help at what they cost. Keyed by the run, so a repeated step pays once and the
 * next run pays for itself. Null when the learner's plan refuses it.
 */
export async function claimQuestionWriting({
  runId,
  ...writing
}: QuestionWriting & { runId: string }): Promise<QuestionWritingClaim | null> {
  const goal = await db.query.goals.findFirst({
    columns: { userId: true },
    where: { id: writing.goalId },
  });

  if (!goal) {
    return null;
  }

  const { userId } = goal;
  const targetId = getHashedUuid(`question-writing:${writing.goalId}:${runId}`);

  const decision = await writeLearnerChange<UsageDecision>({ userId }, async (transaction) => {
    const viewer = await getEntitlementViewerFor(userId, transaction);

    if (!viewer) {
      return unchanged({ status: "unauthorized" });
    }

    const claim = await claimInWrite({ ...writing, targetId, transaction, viewer });
    return claim.recorded ? claim.decision : unchanged(claim.decision);
  });

  if (decision.status !== "allowed") {
    return null;
  }

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
  return { holdId: decision.holdId, targetId, userId };
}

/** Its run gave the learner nothing: the use comes back, and what it spent stays spent. */
export async function returnQuestionWritingUse({
  targetId,
  userId,
}: QuestionWritingClaim): Promise<void> {
  await writeLearnerChange({ userId }, async (tx) => {
    const { rowCount } = await tx
      .update(tables.usageRecords)
      .set({ releasedAt: new Date() })
      .where(
        matching.usageRecords({ kind: "assist", releasedAt: { isNull: true }, targetId, userId }),
      );

    return rowCount ? true : unchanged(false);
  });

  revalidateCacheTags([getAllowanceCacheTag(userId)]);
}
