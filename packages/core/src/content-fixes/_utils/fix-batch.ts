import "server-only";
import { randomUUID } from "node:crypto";
import { type ContentFix, type TransactionClient, db, matching, tables } from "@zoonk/db";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { saveDrawing } from "../../library/drawings/save-drawing";
import { type ContentFixMedia, withoutMarks } from "../media-schema";
import { type FixScope, ofScope, scopeOrganizationId, toWriter } from "./fix-scope";
import {
  type ChangeResolver,
  type PreparedFix,
  inverseChanges,
  writtenKeys,
} from "./prepare-content-fix";
import { prepareContentFixes } from "./prepare-content-fixes";
import { reviewBudgetProblem } from "./review-budget";
import { withoutTeamOnly } from "./team-only-batches";

/** `userId` is null for a change Zoonk itself found, such as a new release. */
export type FixProposer = { clientId: string; userId: string | null };

export type ProposedFix = {
  changes: readonly ChangeResolver[];
  feedbackId?: string | null;
  reason: string;
  revertsId?: string;
};

export type PreparedProposal = { fix: PreparedFix; proposal: ProposedFix };

function label({ count, index }: { count: number; index: number }): string {
  return count > 1 ? `fixes[${String(index)}]: ` : "";
}

function sharedKey({
  index,
  written,
}: {
  index: number;
  written: readonly Set<string>[];
}): { earlier: number; key: string } | null {
  const keys = [...(written[index] ?? [])];
  const earlier = written.slice(0, index).findIndex((other) => keys.some((key) => other.has(key)));
  const key = keys.find((candidate) => written[earlier]?.has(candidate));

  return earlier === -1 || !key ? null : { earlier, key };
}

/** A later fix of the batch writing what an earlier one writes would always find it changed. */
function overlapProblems(prepared: readonly PreparedFix[]): string[] {
  const written = prepared.map((fix) => writtenKeys(fix.changes));

  return written.flatMap((_, index) => {
    const shared = sharedKey({ index, written });

    return shared
      ? [
          `fixes[${String(index)}]: fixes[${String(shared.earlier)}] also changes ${shared.key}; put both in one fix.`,
        ]
      : [];
  });
}

async function feedbackProblems(proposals: readonly ProposedFix[]): Promise<string[]> {
  const ids = [...new Set(proposals.flatMap((proposal) => proposal.feedbackId ?? []))];

  const found =
    ids.length > 0
      ? await db.query.feedback.findMany({ columns: { id: true }, where: { id: { in: [...ids] } } })
      : [];

  const known = new Set(found.map((feedback) => feedback.id));

  return proposals.flatMap((proposal, index) =>
    proposal.feedbackId && !known.has(proposal.feedbackId)
      ? [`${label({ count: proposals.length, index })}No Feedback with id ${proposal.feedbackId}.`]
      : [],
  );
}

/** The budget is for whoever reads someone else's proposal, so a person's own edit has none. */
function budgetProblem(fix: PreparedFix, scope: FixScope): string | null {
  return scope.kind === "company" && scope.byHand ? null : reviewBudgetProblem(fix);
}

/** Every fix of a batch is checked before any is stored, so a batch is proposed whole or not at all. */
export async function prepareBatch(
  proposals: readonly ProposedFix[],
  scope: FixScope,
): Promise<{ prepared: PreparedProposal[] } | { problems: string[] }> {
  const results = await prepareContentFixes(
    proposals.map((proposal) => proposal.changes),
    scope,
  );

  const prepared = results.flatMap((result, index) => {
    const proposal = proposals[index];
    return result.ok && proposal ? [{ fix: result.fix, proposal }] : [];
  });

  const problems = [
    ...results.flatMap((result, index) => {
      const problem = result.ok ? budgetProblem(result.fix, scope) : result.problem;
      return problem ? [`${label({ count: proposals.length, index })}${problem}`] : [];
    }),
    ...(prepared.length === proposals.length
      ? overlapProblems(prepared.map((entry) => entry.fix))
      : []),
    ...(await feedbackProblems(proposals)),
  ];

  return problems.length > 0 ? { problems } : { prepared };
}

function toMedia(fix: PreparedFix, skipsMarks: boolean): ContentFixMedia {
  return fix.media.map((need) => ({
    need,
    result: skipsMarks && need.kind === "marks" ? withoutMarks(need) : null,
  }));
}

/**
 * Saves the drawings a batch's screens name. Whoever proposes a drawing has looked at the lesson, so
 * neither the one it has now nor the new one comes back as one to look at.
 */
async function saveProposedDrawings(
  tx: TransactionClient,
  {
    batch,
    batchId,
    now,
    writer,
  }: { batchId: string; now: Date } & { batch: readonly PreparedProposal[]; writer: string },
): Promise<void> {
  const redrawn = batch.filter(({ fix }) => fix.drawings.length > 0);

  const provenance = {
    generatedAt: now,
    model: writer,
    promptVersion: "setDrawing",
    runId: batchId,
  };

  if (redrawn.length === 0) {
    return;
  }

  await tx
    .update(tables.lessonDrawings)
    .set({ lookedAt: now })
    .where(matching.lessonDrawings({ lessonId: { in: redrawn.map(({ fix }) => fix.unit.id) } }));

  await Promise.all(
    redrawn.flatMap(({ fix }) =>
      fix.drawings.map((drawing) =>
        saveDrawing(tx, {
          drawing: { ...drawing, lookedAt: now, provenance },
          lessonId: fix.unit.id,
        }),
      ),
    ),
  );
}

/**
 * Stores a prepared batch for review and owes the media it needs. A company's edited screen gets no
 * new example box, so a text edit never waits for a model or costs anything.
 */
export async function storeBatch<Refused = never>({
  admit,
  batch,
  needsYes = false,
  proposer,
  requestKept = [],
  requestKey,
  scope,
}: {
  /** Runs first in the same transaction; anything it returns is answered instead of storing. */
  admit?: (tx: TransactionClient, batchId: string) => Promise<Refused | null>;
  batch: readonly PreparedProposal[];
  /** The media waits for someone on the company's team to ask for it (`makeProposedMedia`). */
  needsYes?: boolean;
  proposer: FixProposer;
  /** What of the request stays out, kept beside its key. */
  requestKept?: readonly string[];
  requestKey?: string;
  scope: FixScope;
}): Promise<Refused | { batchId: string; fixes: ContentFix[] }> {
  const batchId = randomUUID();
  const now = new Date();

  return db.transaction(async (tx) => {
    const refused = await admit?.(tx, batchId);

    if (refused) {
      return refused;
    }

    const rows = batch.map(({ fix, proposal }, index) => {
      const media = toMedia(fix, scope.kind === "company");
      const isOwed = media.some(({ result }) => result === null);

      return {
        batchId,
        changes: fix.changes,
        effects: fix.effects,
        feedbackId: proposal.feedbackId,
        media,
        mediaOwedAt: isOwed ? now : null,
        mediaUnconfirmed: isOwed && needsYes,
        organizationId: scopeOrganizationId(scope),
        proposerClientId: proposer.clientId,
        proposerId: proposer.userId,
        reason: proposal.reason,
        requestKept: index === 0 ? [...requestKept] : [],
        requestKey: index === 0 ? requestKey : undefined,
        revertsId: proposal.revertsId,
        unit: fix.unit.kind,
        unitId: fix.unit.id,
      };
    });

    const created =
      rows.length > 0 ? await tx.insert(tables.contentFixes).values(rows).returning() : [];

    await saveProposedDrawings(tx, { batch, batchId, now, writer: toWriter(scope) });

    if (proposer.userId) {
      await oweFollowUps({
        db: tx,
        followUps: created.flatMap((fix) =>
          fix.mediaOwedAt && !fix.mediaUnconfirmed
            ? [{ input: { fixId: fix.id }, kind: "prepareContentFixMedia" as const }]
            : [],
        ),
        userId: proposer.userId,
      });
    }

    return { batchId, fixes: created };
  });
}

type RevertTarget = { batchId?: string; fixId?: string };

async function findApplied(input: RevertTarget, scope: FixScope) {
  const found = await db.query.contentFixes.findMany({
    columns: { batchId: true, changes: true, decidedAt: true, id: true, media: true, status: true },
    orderBy: { id: "asc" },
    where: {
      ...ofScope(scope),
      ...(input.fixId ? { id: input.fixId } : { batchId: input.batchId ?? "" }),
    },
    with: {
      revertedBy: {
        columns: { id: true },
        limit: 1,
        orderBy: { id: "asc" },
        where: { status: { in: ["proposed", "approved", "applied"] } },
      },
    },
  });

  const fixes = scope.kind === "company" ? await withoutTeamOnly(found, scope) : found;
  const name = input.fixId ? `fix ${input.fixId}` : `batch ${input.batchId ?? ""}`;
  const applied = fixes.filter((fix) => fix.status === "applied");

  const wanted = input.fixId ? applied : applied.filter((fix) => fix.revertedBy.length === 0);

  if (fixes.length === 0) {
    return { message: `No ${name}.`, status: "notFound" as const };
  }

  if (applied.length === 0) {
    return {
      message: input.fixId
        ? `Fix ${input.fixId} isn't applied, so there's nothing to undo.`
        : `No fix in ${name} is applied, so there's nothing to undo.`,
      status: "invalid" as const,
    };
  }

  if (wanted.length === 0) {
    return {
      message: `Every applied fix in ${name} is already undone or has an undo waiting for review.`,
      status: "invalid" as const,
    };
  }

  return { applied: wanted, status: "found" as const };
}

export type BuiltProposal =
  | { message: string; status: "invalid" | "notFound" }
  | { proposals: ProposedFix[] };

/** What puts back everything an applied fix, or every applied fix of a batch, replaced, last first. */
export async function buildRevert(
  { reason, ...target }: RevertTarget & { reason: string },
  scope: FixScope,
): Promise<BuiltProposal> {
  const found = await findApplied(target, scope);

  return found.status === "found"
    ? {
        proposals: found.applied
          .toReversed()
          .map((original) => ({
            changes: inverseChanges(original, scope),
            reason,
            revertsId: original.id,
          })),
      }
    : found;
}
