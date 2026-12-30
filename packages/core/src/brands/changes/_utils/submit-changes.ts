import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, db, matching, sql, tables } from "@zoonk/db";
import { type z } from "zod";
import {
  type BuiltProposal,
  type PreparedProposal,
  type ProposedFix,
  buildRevert,
  prepareBatch,
  storeBatch,
} from "../../../content-fixes/_utils/fix-batch";
import { type FixScope } from "../../../content-fixes/_utils/fix-scope";
import { proposedChange } from "../../../content-fixes/_utils/prepare-content-fix";
import { type Json, toJson } from "../../../content-fixes/_utils/resolved-change";
import { listAttached } from "../../../content-fixes/_utils/written-screens";
import { type StoredChange } from "../../../content-fixes/contract";
import { type BrandActor, DASHBOARD_CLIENT } from "../../_utils/brand-actor";
import { holdAttachments } from "../../attachments/_utils/hold-attachments";
import { readIdeas } from "../../courses/_utils/lesson-ideas";
import { readBeside } from "../../courses/_utils/screen-beside";
import { toAnswerKey } from "../../courses/saved-answer";
import { isWebsite } from "../../documents/contract";
import { brandChangesSchema, brandUndoSchema, ownChangesSchema } from "../contract";

/** An agent that keeps proposing would bury the changes a person still has to read. */
const MAX_WAITING_BATCHES = 50;

export type SubmitRefusal =
  | { message: string; status: "invalid" | "notFound" }
  | { status: "tooManyWaiting" };

/** One field of one row, as someone's edit names it. */
export type EditedField = { field: string; id: string };

/** What a person saw in a field they changed. */
export type SeenField = EditedField & { value: Json };

export type Submission = {
  /** What of the request someone else had changed first, which stays out. */
  kept?: readonly string[];
  proposals: ProposedFix[];
  requestKey?: string;
};

type Stored = { batchId: string; status: "stored" };

export function companyScope({
  organizationId,
  seesTeam,
}: BrandActor): Extract<FixScope, { kind: "company" }> {
  return { kind: "company", organizationId, seesTeam };
}

/** The scope of whoever makes a change; approving someone else's takes `companyScope`. */
export function authorScope(actor: BrandActor): FixScope {
  return { ...companyScope(actor), byHand: actor.clientId === DASHBOARD_CLIENT };
}

function describeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
    .join("; ");
}

export function readChanges(actor: BrandActor, input: unknown): SubmitRefusal | Submission {
  const byHand = actor.clientId === DASHBOARD_CLIENT;
  const parsed = (byHand ? ownChangesSchema : brandChangesSchema).safeParse(input);

  if (!parsed.success) {
    return { message: describeIssues(parsed.error), status: "invalid" };
  }

  const { fixes, reason, requestKey } = parsed.data;
  const scope = authorScope(actor);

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
  const earlier = await findSameRequest(db, { actor, requestKey });

  if (earlier) {
    return { batchId: earlier, status: "stored" };
  }

  const built: BuiltProposal = await buildRevert(target, authorScope(actor));
  return "proposals" in built ? { proposals: built.proposals, requestKey } : built;
}

async function findSameRequest(
  client: TransactionClient,
  { actor, requestKey }: { actor: BrandActor; requestKey?: string },
): Promise<string | null> {
  if (!requestKey) {
    return null;
  }

  const fix = await client.query.contentFixes.findFirst({
    columns: { batchId: true },
    where: { organizationId: actor.organizationId, requestKey },
  });

  return fix?.batchId ?? null;
}

async function hasTooManyWaiting(
  tx: TransactionClient,
  { organizationId }: BrandActor,
): Promise<boolean> {
  const waiting = await tx
    .selectDistinct({ batchId: tables.contentFixes.batchId })
    .from(tables.contentFixes)
    .where(
      matching.contentFixes({
        organizationId,
        proposerClientId: { ne: DASHBOARD_CLIENT },
        status: "proposed",
      }),
    )
    .limit(MAX_WAITING_BATCHES);

  return waiting.length >= MAX_WAITING_BATCHES;
}

/** The company's name and settings take an admin. */
const ADMIN_MODELS: ReadonlySet<string> = new Set(["BrandSite", "Organization"]);

export function needsAdmin(changes: readonly { model: string }[]): boolean {
  return changes.some((change) => ADMIN_MODELS.has(change.model));
}

const FREE_WEBSITE_CHANGES: ReadonlySet<string> = new Set([
  "archive",
  "leaveFindings",
  "restore",
  "takeFindings",
]);

/** What a company's page says, shows and is made of. A lesson's content isn't among them. */
const FREE_MODELS: ReadonlySet<StoredChange["model"]> = new Set<StoredChange["model"]>([
  "AcademyCourse",
  "BrandPage",
  "BrandSite",
  "BrandTopic",
  "Organization",
  "Product",
  "ProductUse",
  "ProductWord",
]);

/**
 * A company puts its page right before any plan, and connects the websites it's made from. While it
 * sets up its academy, so is everything else it wants read.
 */
function isFree(change: StoredChange, inSetup: boolean): boolean {
  if (FREE_MODELS.has(change.model)) {
    return true;
  }

  if (change.model !== "BrandDocument") {
    return false;
  }

  if (change.op === "create") {
    return inSetup || isWebsite(change.row);
  }

  return inSetup || FREE_WEBSITE_CHANGES.has(change.op);
}

/** One change that takes a plan, and all it was sent with does. */
export function needsPlan(
  changes: readonly StoredChange[],
  { inSetup }: { inSetup: boolean },
): boolean {
  return changes.some((change) => !isFree(change, inSetup));
}

export async function prepareChanges(actor: BrandActor, { proposals }: Submission) {
  const batch = await prepareBatch(proposals, authorScope(actor));

  return "problems" in batch
    ? { message: batch.problems.join("\n"), status: "invalid" as const }
    : { fixes: batch.prepared, status: "ready" as const };
}

type Replaced = EditedField & { before: Json };

/** A lesson's screens as they were, and what people got back there where the change says. */
function listReplacedScreens({
  after,
  before: { screens, summary },
  id: lessonId,
  proposal,
  said = [],
  taken = [],
}: Extract<StoredChange, { op: "setScreens" }>): Replaced[] {
  const entries = proposal?.screens ?? [];
  const kept = new Set(entries.flatMap((entry) => ("id" in entry ? [entry.id] : [])));

  return [
    { before: toJson(readIdeas(summary)), field: "ideas", id: lessonId },
    ...screens.flatMap((screen) => {
      const { content, id, mediaAssetId } = screen;
      const answers = taken.filter(({ screenId }) => screenId === id);

      return [
        { before: toJson(readBeside(screen)), field: "beside", id },
        { before: content, field: "content", id },
        { before: mediaAssetId, field: "pictureId", id },
        ...(kept.has(id)
          ? []
          : [
              { before: answers.map(({ asked, text }) => ({ asked, text })), field: "answers", id },
            ]),
      ];
    }),
    ...said.flatMap(({ asked, before, screenId }) => {
      const entry = entries[after.screens.findIndex(({ id }) => id === screenId)];

      return entry && "id" in entry
        ? [{ before, field: toAnswerKey("", asked), id: entry.id }]
        : [];
    }),
  ];
}

/** What each change would replace, field by field. */
function listReplaced(change: StoredChange): Replaced[] {
  if (change.op === "setScreens") {
    return listReplacedScreens(change);
  }

  if (change.op === "retire" && change.taken) {
    const { id, taken } = change;

    return [
      { before: taken.content, field: "content", id },
      { before: taken.answers, field: "answers", id },
    ];
  }

  // A website goes with its products, one added meanwhile included.
  if (change.op === "archive" && change.model === "BrandDocument") {
    return [{ before: change.state.productIds, field: "productIds", id: change.id }];
  }

  // A chapter goes with its lessons, one added meanwhile included.
  if (change.op === "archive" && change.model === "Chapter") {
    return [{ before: change.state.lessonIds, field: "lessonIds", id: change.id }];
  }

  if (!("fields" in change)) {
    return [];
  }

  const answers = change.model === "Item" && change.op === "replace" ? change.answers : [];

  return [
    ...change.fields.map(({ before, field }) => ({ before, field, id: change.id })),
    ...(answers ?? []).map(({ answer, before }) => ({
      before,
      field: toAnswerKey("", { kind: "answer", words: answer }),
      id: change.id,
    })),
  ];
}

/** The fields that no longer say what the person saw, by what the changes would replace. */
export function findChangedSince(
  fixes: readonly PreparedProposal[],
  seen: readonly SeenField[],
): EditedField[] {
  const replaced = fixes.flatMap(({ fix }) =>
    fix.changes.flatMap((change) => listReplaced(change)),
  );

  return seen
    .filter(({ field, id, value }) =>
      replaced.some(
        (entry) =>
          entry.id === id && entry.field === field && !isDeepStrictEqual(entry.before, value),
      ),
    )
    .map(({ field, id }) => ({ field, id }));
}

/**
 * Stores a company's changes. The same `requestKey` again finds the batch it made the first time.
 * `check` reads what they would replace, and anything it returns is answered instead of storing.
 */
export async function submitChanges<Refused = never>(
  actor: BrandActor,
  submission: Submission,
  check?: (fixes: readonly PreparedProposal[]) => Promise<Refused | null>,
): Promise<Refused | Stored | SubmitRefusal> {
  const { kept, requestKey } = submission;
  const earlier = await findSameRequest(db, { actor, requestKey });

  if (earlier) {
    return { batchId: earlier, status: "stored" };
  }

  const prepared = await prepareChanges(actor, submission);

  if (prepared.status !== "ready") {
    return prepared;
  }

  const refused = await check?.(prepared.fixes);

  if (refused) {
    return refused;
  }

  const byHand = actor.clientId === DASHBOARD_CLIENT;

  const attached = listAttached(prepared.fixes.flatMap(({ fix }) => fix.changes));

  const stored = await storeBatch<{ batchId: string } | SubmitRefusal>({
    admit: async (tx, newBatchId) => {
      await tx.execute(
        sql`SELECT id FROM organizations WHERE id = ${actor.organizationId}::uuid FOR NO KEY UPDATE`,
      );

      const batchId = await findSameRequest(tx, { actor, requestKey });

      if (batchId) {
        return { batchId };
      }

      if (!byHand && (await hasTooManyWaiting(tx, actor))) {
        return { status: "tooManyWaiting" };
      }

      const isHeld = await holdAttachments(tx, {
        batchId: newBatchId,
        ids: [...new Set(attached.map(({ id }) => id))],
        organizationId: actor.organizationId,
      });

      return isHeld
        ? null
        : {
            message: "Another change took one of its pictures first. Attach it again.",
            status: "invalid",
          };
    },
    batch: prepared.fixes,
    needsYes: !byHand,
    proposer: actor,
    requestKept: kept,
    requestKey,
    scope: companyScope(actor),
  });

  return "batchId" in stored ? { batchId: stored.batchId, status: "stored" } : stored;
}
