import "server-only";
import { prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type CompanyEditor, getCompanyEditor } from "../../companies/get-company-editor";
import { applyApprovedBatch } from "../../content-fixes/_utils/apply-approved-batch";
import { type ContentFixOutcome } from "../../content-fixes/_utils/decision";
import { ofScope } from "../../content-fixes/_utils/fix-scope";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { type BrandRefusal } from "../_utils/brand-actor";
import { isCompanyFull } from "../billing/full-bills";
import { holdsRole } from "../team/roles";
import { logBrandChange } from "./_utils/log-change";
import {
  type EditedField,
  type SeenField,
  type SubmitRefusal,
  authorScope,
  findChangedSince,
  needsAdmin,
  readChanges,
  readUndo,
  submitChanges,
} from "./_utils/submit-changes";

type Refusal =
  | BrandRefusal
  | SubmitRefusal
  | { status: "subscriptionNeeded" }
  /** Someone changed these since the person saw them, so nothing was written. */
  | { fields: EditedField[]; status: "changed" };

type PublishResult =
  | Refusal
  | { batchId: string; fixes: ContentFixOutcome[]; status: "published" }
  /** New pictures are still being drawn; `publishPreparedChanges` finishes once they're ready. */
  | { batchId: string; status: "preparing" }
  /** Its pictures wait for room under the company's limit, then `publishPreparedChanges` finishes. */
  | { batchId: string; status: "limitReached" };

/** Only a person publishes without a passkey: what an AI proposed, even for them, needs one. */
async function getPublisher(organizationId?: string) {
  const actor = await getCompanyEditor({ needsPlan: true, organizationId, role: "member" });

  return actor.status === "ready" && actor.clientId !== DASHBOARD_CLIENT
    ? { status: "forbidden" as const }
    : actor;
}

/** Publishes what this same person changed by hand, and nothing anyone or anything else proposed. */
async function publishOwn(actor: CompanyEditor, batchId: string): Promise<PublishResult> {
  const scope = authorScope(actor);

  const own = {
    ...ofScope(scope),
    batchId,
    proposerClientId: DASHBOARD_CLIENT,
    proposerId: actor.userId,
  };

  const fixes = await prisma.contentFix.findMany({
    include: { reverts: { select: { proposerClientId: true } } },
    where: own,
  });

  if (fixes.length === 0) {
    return { message: `No changes of yours in ${batchId}.`, status: "notFound" };
  }

  const changes = fixes.flatMap((fix) => contentFixChangesSchema.parse(fix.changes));

  if (needsAdmin(changes) && !holdsRole(actor.role, "admin")) {
    return { status: "forbidden" };
  }

  if (fixes.some((fix) => fix.status === "proposed" && fix.mediaOwedAt)) {
    const isFull = await isCompanyFull(actor.organizationId);
    return { batchId, status: isFull ? "limitReached" : "preparing" };
  }

  await prisma.contentFix.updateMany({
    data: { deciderId: actor.userId, status: "approved" },
    where: { ...own, mediaOwedAt: null, status: "proposed" },
  });

  // One press goes live whole, and so does its undo. What a tool proposed were separate changes.
  const isWhole = fixes.every(
    ({ reverts }) => !reverts || reverts.proposerClientId === DASHBOARD_CLIENT,
  );

  const decided = await applyApprovedBatch({ batchId, deciderId: actor.userId, isWhole, scope });
  return { batchId, fixes: decided.fixes, status: "published" };
}

async function publish(
  {
    action,
    organizationId,
    seen = [],
  }: { action: "publish" | "undo"; organizationId?: string; seen?: readonly SeenField[] },
  read: (actor: CompanyEditor) => ReturnType<typeof readUndo> | ReturnType<typeof readChanges>,
): Promise<PublishResult> {
  const actor = await getPublisher(organizationId);

  if (actor.status !== "ready") {
    return actor;
  }

  const submission = await read(actor);

  const stored =
    "status" in submission
      ? submission
      : await submitChanges(actor, submission, (fixes) => {
          const fields = findChangedSince(fixes, seen);
          return fields.length > 0 ? { fields, status: "changed" as const } : null;
        });

  // Undo is offered only for what can go back (`canGoBack`), so only a later change stops one, or
  // someone who undid it first.
  const isStale = action === "undo" && stored.status === "invalid";
  const refused = isStale ? { fields: [], status: "changed" as const } : stored;
  const result = refused.status === "stored" ? await publishOwn(actor, refused.batchId) : refused;

  logBrandChange({
    action,
    actor,
    batchId: stored.status === "stored" ? stored.batchId : null,
    outcome: result.status,
  });

  return result;
}

/**
 * Publishes a member's own edit from the dashboard. It's recorded like any change and can be
 * undone, so it needs no passkey.
 */
export function publishBrandChanges({
  input,
  kept,
  organizationId,
  seen,
}: {
  input: unknown;
  /** What of the same request stays out, told again when it's sent again. */
  kept?: readonly string[];
  organizationId?: string;
  /** What the person saw in the fields they changed, so nothing newer is written over. */
  seen?: readonly SeenField[];
}): Promise<PublishResult> {
  return publish({ action: "publish", organizationId, seen }, (actor) => {
    const changes = readChanges(actor, input);
    return "proposals" in changes ? { ...changes, kept } : changes;
  });
}

/** Puts back what a change replaced, as a new change. One made since stays, and the undo ends stale. */
export function undoBrandChanges({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<PublishResult> {
  return publish({ action: "undo", organizationId }, (actor) => readUndo(actor, input));
}

/** Finishes a person's own edit that waited for its pictures, or that a crash cut short. */
export async function publishPreparedChanges({
  batchId,
  organizationId,
}: {
  batchId: string;
  organizationId?: string;
}): Promise<PublishResult> {
  const actor = await getPublisher(organizationId);

  if (actor.status !== "ready") {
    return actor;
  }

  const result = isUuid(batchId)
    ? await publishOwn(actor, batchId)
    : { message: "No such changes.", status: "notFound" as const };

  logBrandChange({ action: "publish", actor, batchId, outcome: result.status });
  return result;
}
