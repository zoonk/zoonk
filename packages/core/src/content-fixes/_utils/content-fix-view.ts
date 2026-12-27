import { type ContentFix } from "@zoonk/db";
import { logInfo } from "@zoonk/utils/logger";
import { getContentFixReviewUrl } from "../batches";
import { contentFixChangesSchema, readContentFixEffects } from "../contract";
import { readContentFixMedia } from "../media-schema";
import { type PreparedFix } from "./prepare-content-fix";

export function describePreparedFix({
  fix,
  proposal,
}: {
  fix: PreparedFix;
  proposal: { feedbackId?: string | null; reason: string };
}) {
  const { drawings: _drawings, unit, ...prepared } = fix;

  return {
    ...prepared,
    feedbackId: proposal.feedbackId ?? null,
    reason: proposal.reason,
    unit: unit.kind,
    unitId: unit.id,
  };
}

export function toContentFixView(fix: ContentFix) {
  return {
    batchId: fix.batchId,
    changes: contentFixChangesSchema.parse(fix.changes),
    effects: readContentFixEffects(fix),
    feedbackId: fix.feedbackId,
    id: fix.id,
    media: readContentFixMedia(fix.media),
    mediaOwed: fix.mediaOwedAt !== null,
    reason: fix.reason,
    revertsId: fix.revertsId,
    reviewUrl: getContentFixReviewUrl(fix.id),
    staleReason: fix.staleReason,
    status: fix.status,
    unit: fix.unit,
    unitId: fix.unitId,
  };
}

export type ContentFixView = ReturnType<typeof toContentFixView>;

/** One line per proposal or decision: who, which fix and what happened, never the content itself. */
export function logContentFix(entry: {
  action:
    | "apply"
    | "approve"
    | "check"
    | "propose"
    | "reject"
    | "resume"
    | "retryMedia"
    | "revert"
    | "withdraw";
  actorUserId: string | null;
  batchId?: string | null;
  clientId?: string | null;
  fixId?: string | null;
  outcome: string;
  started: number;
}) {
  logInfo(
    JSON.stringify({
      action: entry.action,
      actorUserId: entry.actorUserId,
      batchId: entry.batchId ?? null,
      clientId: entry.clientId ?? null,
      durationMs: Math.round(performance.now() - entry.started),
      event: "staff.contentFix",
      fixId: entry.fixId ?? null,
      outcome: entry.outcome,
    }),
  );
}
