import "server-only";
import { type TransactionClient, prisma } from "@zoonk/db";
import { type z } from "zod";
import {
  type BuiltProposal,
  type ProposedFix,
  buildRevert,
  prepareBatch,
  storeBatch,
} from "../../../content-fixes/_utils/fix-batch";
import { type FixScope } from "../../../content-fixes/_utils/fix-scope";
import { proposedChange } from "../../../content-fixes/_utils/prepare-content-fix";
import { type BrandActor, DASHBOARD_CLIENT } from "../../_utils/brand-actor";
import { brandChangesSchema, brandUndoSchema } from "../contract";

/** An agent that keeps proposing would bury the changes a person still has to read. */
const MAX_WAITING_BATCHES = 50;

export type SubmitRefusal =
  | { message: string; status: "invalid" | "notFound" }
  | { status: "tooManyWaiting" };

export type Submission = { proposals: ProposedFix[]; requestKey?: string };

type Stored = { batchId: string; status: "stored" };

export function companyScope({ organizationId, seesTeam }: BrandActor): FixScope {
  return { kind: "company", organizationId, seesTeam };
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
    .join("; ");
}

export function readChanges(actor: BrandActor, input: unknown): SubmitRefusal | Submission {
  const parsed = brandChangesSchema.safeParse(input);

  if (!parsed.success) {
    return { message: describeIssues(parsed.error), status: "invalid" };
  }

  const { fixes, reason, requestKey } = parsed.data;
  const scope = companyScope(actor);

  return {
    proposals: fixes.map((fix) => ({
      changes: fix.changes.map((change) => proposedChange(change, scope)),
      reason: fix.reason ?? reason,
    })),
    requestKey,
  };
}

/** The same request sent again finds the undo it made, which leaves nothing to build a second from. */
export async function readUndo(
  actor: BrandActor,
  input: unknown,
): Promise<Stored | SubmitRefusal | Submission> {
  const parsed = brandUndoSchema.safeParse(input);

  if (!parsed.success) {
    return { message: describeIssues(parsed.error), status: "invalid" };
  }

  const { requestKey, ...target } = parsed.data;
  const earlier = await findSameRequest(prisma, { actor, requestKey });

  if (earlier) {
    return { batchId: earlier, status: "stored" };
  }

  const built: BuiltProposal = await buildRevert(target, companyScope(actor));
  return "proposals" in built ? { proposals: built.proposals, requestKey } : built;
}

async function findSameRequest(
  db: TransactionClient,
  { actor, requestKey }: { actor: BrandActor; requestKey?: string },
): Promise<string | null> {
  if (!requestKey) {
    return null;
  }

  const fix = await db.contentFix.findUnique({
    select: { batchId: true },
    where: { organizationRequest: { organizationId: actor.organizationId, requestKey } },
  });

  return fix?.batchId ?? null;
}

async function hasTooManyWaiting(
  tx: TransactionClient,
  { organizationId }: BrandActor,
): Promise<boolean> {
  const waiting = await tx.contentFix.findMany({
    distinct: ["batchId"],
    select: { batchId: true },
    take: MAX_WAITING_BATCHES,
    where: { organizationId, proposerClientId: { not: DASHBOARD_CLIENT }, status: "proposed" },
  });

  return waiting.length >= MAX_WAITING_BATCHES;
}

/** The company's name and settings take an admin. */
const ADMIN_MODELS: ReadonlySet<string> = new Set(["BrandSite", "Organization"]);

export function needsAdmin(changes: readonly { model: string }[]): boolean {
  return changes.some((change) => ADMIN_MODELS.has(change.model));
}

export async function prepareChanges(actor: BrandActor, { proposals }: Submission) {
  const batch = await prepareBatch(proposals, companyScope(actor));

  return "problems" in batch
    ? { message: batch.problems.join("\n"), status: "invalid" as const }
    : { fixes: batch.prepared, status: "ready" as const };
}

/** Stores a company's changes. The same `requestKey` again finds the batch it made the first time. */
export async function submitChanges(
  actor: BrandActor,
  submission: Submission,
): Promise<Stored | SubmitRefusal> {
  const { requestKey } = submission;
  const earlier = await findSameRequest(prisma, { actor, requestKey });

  if (earlier) {
    return { batchId: earlier, status: "stored" };
  }

  const prepared = await prepareChanges(actor, submission);

  if (prepared.status !== "ready") {
    return prepared;
  }

  const byHand = actor.clientId === DASHBOARD_CLIENT;

  const stored = await storeBatch<{ batchId: string } | { status: "tooManyWaiting" }>({
    admit: async (tx) => {
      await tx.$queryRaw`SELECT id FROM organizations WHERE id = ${actor.organizationId}::uuid FOR NO KEY UPDATE`;
      const batchId = await findSameRequest(tx, { actor, requestKey });

      if (batchId) {
        return { batchId };
      }

      return !byHand && (await hasTooManyWaiting(tx, actor)) ? { status: "tooManyWaiting" } : null;
    },
    batch: prepared.fixes,
    needsYes: !byHand,
    proposer: actor,
    requestKey,
    scope: companyScope(actor),
  });

  return "batchId" in stored ? { batchId: stored.batchId, status: "stored" } : stored;
}
