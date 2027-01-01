import "server-only";
import { type Filter, db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { applyApprovedBatch } from "../../content-fixes/_utils/apply-approved-batch";
import { type ContentFixOutcome } from "../../content-fixes/_utils/decision";
import { ofScope } from "../../content-fixes/_utils/fix-scope";
import { type StoredChange, contentFixChangesSchema } from "../../content-fixes/contract";
import {
  type BrandActor,
  type BrandRefusal,
  DASHBOARD_CLIENT,
  getBrandActor,
  getOwnerActor,
} from "../_utils/brand-actor";
import { isInSetup } from "../_utils/setup";
import { isCompanyFull } from "../billing/full-bills";
import { findBrandSubscription } from "../sites/subscription";
import { holdsRole } from "../team/roles";
import { logBrandChange } from "./_utils/log-change";
import {
  type EditedField,
  type SeenField,
  type SubmitRefusal,
  authorScope,
  findChangedSince,
  needsAdmin,
  needsPlan,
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

type Unstored = Extract<Refusal, { status: "changed" | "subscriptionNeeded" }>;

type PublishResult =
  | Refusal
  | { batchId: string; fixes: ContentFixOutcome[]; status: "published" }
  /** New pictures are still being drawn; `publishPreparedChanges` finishes once they're ready. */
  | { batchId: string; status: "preparing" }
  /** Its pictures wait for room under the company's limit, then `publishPreparedChanges` finishes. */
  | { batchId: string; status: "limitReached" };

/** Only a person publishes without a passkey: what an AI proposed, even for them, needs one. */
async function getPublisher(organizationId?: string) {
  const actor = await getBrandActor({ organizationId, role: "member" });

  return actor.status === "ready" && actor.clientId !== DASHBOARD_CLIENT
    ? { status: "forbidden" as const }
    : actor;
}

/** Whether these changes take a plan the company doesn't have. */
async function lacksPlan({ organizationId }: BrandActor, changes: readonly StoredChange[]) {
  const inSetup = await isInSetup(organizationId);
  return needsPlan(changes, { inSetup }) && !(await findBrandSubscription({ organizationId }));
}

/** Publishes what this same person changed by hand, and nothing anyone or anything else proposed. */
async function publishOwn(
  actor: BrandActor,
  batchId: string,
  { isFree = false }: { isFree?: boolean } = {},
): Promise<PublishResult> {
  const scope = authorScope(actor);

  const own = {
    ...ofScope(scope),
    batchId,
    proposerClientId: DASHBOARD_CLIENT,
    proposerId: actor.userId,
  } satisfies Filter<"contentFixes">;

  const fixes = await db.query.contentFixes.findMany({
    where: own,
    with: { reverts: { columns: { proposerClientId: true } } },
  });

  if (fixes.length === 0) {
    return { message: `No changes of yours in ${batchId}.`, status: "notFound" };
  }

  const changes = fixes.flatMap((fix) => contentFixChangesSchema.parse(fix.changes));

  if (needsAdmin(changes) && !holdsRole(actor.role, "admin")) {
    return { status: "forbidden" };
  }

  if (!isFree && (await lacksPlan(actor, changes))) {
    return { status: "subscriptionNeeded" };
  }

  if (fixes.some((fix) => fix.status === "proposed" && fix.mediaOwedAt)) {
    const isFull = await isCompanyFull(actor.organizationId);
    return { batchId, status: isFull ? "limitReached" : "preparing" };
  }

  await db
    .update(tables.contentFixes)
    .set({ deciderId: actor.userId, status: "approved" })
    .where(matching.contentFixes({ ...own, mediaOwedAt: { isNull: true }, status: "proposed" }));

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
    actor,
    isFree = false,
    seen = [],
  }: {
    action: "publish" | "undo";
    actor: Awaited<ReturnType<typeof getPublisher>>;
    isFree?: boolean;
    seen?: readonly SeenField[];
  },
  read: (actor: BrandActor) => ReturnType<typeof readUndo> | ReturnType<typeof readChanges>,
): Promise<PublishResult> {
  if (actor.status !== "ready") {
    return actor;
  }

  const submission = await read(actor);

  const stored =
    "status" in submission
      ? submission
      : await submitChanges<Unstored>(actor, submission, async (fixes) => {
          // Before anything is stored, so a refused edit leaves nothing waiting for its pictures.
          if (
            !isFree &&
            (await lacksPlan(
              actor,
              fixes.flatMap(({ fix }) => fix.changes),
            ))
          ) {
            return { status: "subscriptionNeeded" };
          }

          const fields = findChangedSince(fixes, seen);
          return fields.length > 0 ? { fields, status: "changed" } : null;
        });

  // Undo is offered only for what can go back (`canGoBack`), so only a later change stops one, or
  // someone who undid it first.
  const isStale = action === "undo" && stored.status === "invalid";
  const refused = isStale ? { fields: [], status: "changed" as const } : stored;

  const result =
    refused.status === "stored" ? await publishOwn(actor, refused.batchId, { isFree }) : refused;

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
export async function publishBrandChanges({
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
  const actor = await getPublisher(organizationId);

  return publish({ action: "publish", actor, seen }, (publisher) => {
    const changes = readChanges(publisher, input);
    return "proposals" in changes ? { ...changes, kept } : changes;
  });
}

/**
 * Internal workflow bridge: a change the company's team asked for, which a run finishes for its owner.
 * `isFree` is for what Zoonk itself writes for a company with no plan.
 */
export async function publishForOwner({
  input,
  isFree,
  organizationId,
}: {
  input: unknown;
  isFree?: boolean;
  organizationId: string;
}): Promise<PublishResult> {
  const actor = await getOwnerActor(organizationId);
  return publish({ action: "publish", actor, isFree }, (owner) => readChanges(owner, input));
}

/** Puts back what a change replaced, as a new change. One made since stays, and the undo ends stale. */
export async function undoBrandChanges({
  input,
  organizationId,
}: {
  input: unknown;
  organizationId?: string;
}): Promise<PublishResult> {
  const actor = await getPublisher(organizationId);
  return publish({ action: "undo", actor }, (publisher) => readUndo(publisher, input));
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
