import "server-only";
import { createHash } from "node:crypto";
import { BRAND_PROPOSE_SCOPE } from "@zoonk/auth/brand-access-contract";
import { type PasskeyAssertion } from "@zoonk/auth/passkeys/passkey-approval-contract";
import { PASSKEY_REGISTRATION_ORIGIN } from "@zoonk/auth/passkeys/relying-party";
import { type ContentFix, type Filter, db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { type PasskeyHold, passPasskeyGate } from "../../approvals/passkey-gate";
import { revalidateCacheTags } from "../../cache/revalidate-cache-tags";
import { brandTeamTag } from "../../cache/tags";
import { type CompanyAuthor, getCompanyEditor } from "../../companies/get-company-editor";
import { applyApprovedBatch } from "../../content-fixes/_utils/apply-approved-batch";
import { closeProposed } from "../../content-fixes/_utils/close-proposed";
import { type ContentFixOutcome, readOutcomes } from "../../content-fixes/_utils/decision";
import { ofScope } from "../../content-fixes/_utils/fix-scope";
import { withoutTeamOnly } from "../../content-fixes/_utils/team-only-batches";
import { withdrawProposal } from "../../teams/proposals/propose";
import { type BrandRefusal } from "../_utils/brand-actor";
import { companyScope } from "./_utils/change-scope";
import { logBrandChange } from "./_utils/log-change";
import { lacksPlanForTool, toFixes } from "./_utils/plan-needed";

type Decided = { fixes: ContentFixOutcome[]; status: "decided" };

/** Names this person's decision on exactly these changes, media included, as they are now. */
export function digestReview(
  { organizationId, userId }: Pick<CompanyAuthor, "organizationId" | "userId">,
  fixes: readonly Pick<ContentFix, "changes" | "effects" | "id" | "media">[],
): string {
  const shown = fixes
    .map(({ changes, effects, id, media }) => ({ changes, effects, id, media }))
    .toSorted((left, right) => left.id.localeCompare(right.id));

  return createHash("sha256")
    .update(JSON.stringify(["approve", organizationId, userId, shown]))
    .digest("base64url");
}

/**
 * Approves the changes the review showed and applies them, on zoonk.com. Without `approval` it
 * returns what the person's own passkey has to sign. `reviewed` comes from the review; `changed`
 * means those changes aren't what's waiting now, so the person reads them again first.
 */
export async function approveBrandChanges({
  approval,
  batchId,
  fixIds,
  organizationId,
  reviewed,
}: {
  approval?: PasskeyAssertion;
  batchId: string;
  fixIds: readonly string[];
  organizationId: string;
  reviewed: string;
}): Promise<BrandRefusal | Decided | PasskeyHold | { status: "changed" | "subscriptionNeeded" }> {
  const actor = await getCompanyEditor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  // A team's course is approved with who gets it, on Teams' own page and by one passkey over both.
  if (actor.product === "teams") {
    return { status: "notFound" };
  }

  const selected = [...new Set(fixIds)];

  if (!isUuid(batchId) || selected.length === 0 || !selected.every((id) => isUuid(id))) {
    return { status: "notFound" };
  }

  const waiting = {
    ...ofScope(companyScope(actor)),
    batchId,
    id: { in: [...selected] },
    mediaOwedAt: { isNull: true },
    status: "proposed",
  } satisfies Filter<"contentFixes">;

  const fixes = await db.query.contentFixes.findMany({ where: waiting });

  if (fixes.length !== selected.length || digestReview(actor, fixes) !== reviewed) {
    return { status: "changed" };
  }

  if (await lacksPlanForTool(actor, toFixes(fixes))) {
    return { status: "subscriptionNeeded" };
  }

  const gate = await passPasskeyGate({
    approval,
    identifier: `brand-changes:${batchId}:${reviewed}`,
    origin: PASSKEY_REGISTRATION_ORIGIN,
    userId: actor.userId,
  });

  if (gate.status !== "approved") {
    return gate;
  }

  await db
    .update(tables.contentFixes)
    .set({ deciderId: actor.userId, status: "approved" })
    .where(matching.contentFixes(waiting));

  return applyDecided("approve", actor, batchId);
}

async function applyDecided(
  action: "approve" | "resume",
  actor: CompanyAuthor,
  batchId: string,
): Promise<Decided> {
  const { fixes } = await applyApprovedBatch({
    batchId,
    deciderId: actor.userId,
    scope: companyScope(actor),
  });

  const outcome = [...new Set(fixes.map((fix) => fix.status))].toSorted().join(",");
  logBrandChange({ action, actor, batchId, outcome });
  return { fixes, status: "decided" };
}

/**
 * Applies what this same person already approved but a crash left unfinished. Nothing else can
 * join, so it needs no new passkey, only the role it took to approve.
 */
export async function resumeBrandChanges({
  batchId,
  organizationId,
}: {
  batchId: string;
  organizationId: string;
}): Promise<BrandRefusal | Decided | { status: "subscriptionNeeded" }> {
  const actor = await getCompanyEditor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  if (!isUuid(batchId)) {
    return { status: "notFound" };
  }

  const approved = await db.query.contentFixes.findMany({
    where: { ...ofScope(companyScope(actor)), batchId, status: "approved" },
  });

  return (await lacksPlanForTool(actor, toFixes(approved)))
    ? { status: "subscriptionNeeded" }
    : applyDecided("resume", actor, batchId);
}

async function close({
  action,
  actor,
  batchId,
  onlyOwn,
}: {
  action: "reject" | "withdraw";
  actor: CompanyAuthor;
  batchId: string;
  onlyOwn: boolean;
}): Promise<BrandRefusal | (Decided & { closed: number })> {
  const shown = isUuid(batchId) ? await withoutTeamOnly([{ batchId }], actor) : [];

  if (shown.length === 0) {
    return { status: "notFound" };
  }

  const scope = companyScope(actor);
  const where = { batchId, ...(onlyOwn && { proposerId: actor.userId }) };

  const closed = await closeProposed({
    scope,
    status: action === "reject" ? "rejected" : "withdrawn",
    userId: actor.userId,
    where,
  });

  const fixes = await readOutcomes(where, scope);

  if (fixes.length === 0) {
    return { status: "notFound" };
  }

  revalidateCacheTags([brandTeamTag(actor.organizationId)]);
  logBrandChange({ action, actor, batchId, outcome: closed > 0 ? "closed" : "unchanged" });
  return { closed, fixes, status: "decided" };
}

/** Turns down what still waits. Nothing changes, so it needs an admin but no passkey. */
export async function rejectBrandChanges({
  batchId,
  organizationId,
}: {
  batchId: string;
  organizationId?: string;
}) {
  const actor = await getCompanyEditor({ organizationId, role: "admin" });

  return actor.status === "ready"
    ? close({ action: "reject", actor, batchId, onlyOwn: false })
    : actor;
}

/** Takes back what this person, or their AI, proposed and nobody approved yet. */
export async function withdrawBrandChanges({
  batchId,
  organizationId,
}: {
  batchId: string;
  organizationId?: string;
}) {
  const actor = await getCompanyEditor({
    organizationId,
    role: "member",
    toolScope: BRAND_PROPOSE_SCOPE,
  });

  if (actor.status !== "ready") {
    return actor;
  }

  if (actor.product === "teams" && isUuid(batchId)) {
    await withdrawProposal({ ...actor, id: batchId });
  }

  return close({ action: "withdraw", actor, batchId, onlyOwn: true });
}
