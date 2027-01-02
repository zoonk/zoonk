import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type TransactionClient, db, matching, sql, tables } from "@zoonk/db";
import { type z } from "zod";
import { type CompanyCaller, DASHBOARD_CLIENT } from "../../../companies/company-caller";
import { type CompanyAuthor } from "../../../companies/get-company-editor";
import {
  type BuiltProposal,
  type PreparedProposal,
  type ProposedFix,
  buildRevert,
  prepareBatch,
  storeBatch,
} from "../../../content-fixes/_utils/fix-batch";
import { proposedChange } from "../../../content-fixes/_utils/prepare-content-fix";
import { type Json, toJson } from "../../../content-fixes/_utils/resolved-change";
import { findFramedPicture, listAttached } from "../../../content-fixes/_utils/written-screens";
import { type StoredChange } from "../../../content-fixes/contract";
import { findMixedPicture } from "../../attachments/_utils/attached-copies";
import { cutFramed } from "../../attachments/_utils/cut-framed";
import { holdAttachments } from "../../attachments/_utils/hold-attachments";
import { readIdeas } from "../../courses/_utils/lesson-ideas";
import { readBeside } from "../../courses/_utils/screen-beside";
import { toAnswerKey } from "../../courses/saved-answer";
import { brandChangesSchema, brandUndoSchema, ownChangesSchema } from "../contract";
import { authorScope, companyScope } from "./change-scope";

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
  /** The same with only what each cropped picture shows, or null when none is cropped. */
  cut?: () => Promise<ProposedFix[] | null>;
  /** What of the request someone else had changed first, which stays out. */
  kept?: readonly string[];
  proposals: ProposedFix[];
  requestKey?: string;
};

type Stored = { batchId: string; status: "stored" };

function describeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "body"}: ${issue.message}`)
    .join("; ");
}

export function readChanges(actor: CompanyAuthor, input: unknown): SubmitRefusal | Submission {
  const byHand = actor.clientId === DASHBOARD_CLIENT;
  const parsed = (byHand ? ownChangesSchema : brandChangesSchema).safeParse(input);

  if (!parsed.success) {
    return { message: describeIssues(parsed.error), status: "invalid" };
  }

  const { fixes, reason, requestKey } = parsed.data;
  const scope = authorScope(actor);

  const toProposals = (changes: readonly (readonly unknown[])[]) =>
    fixes.map((fix, index) => ({
      changes: (changes[index] ?? []).map((change) => proposedChange(change, scope)),
      reason: fix.reason ?? reason,
    }));

  const asked = fixes.map((fix) => fix.changes);

  return {
    cut: async () => {
      const cut = await cutFramed(actor, asked);
      return cut && toProposals(cut);
    },
    proposals: toProposals(asked),
    requestKey,
  };
}

/** The same request sent again finds the undo it made, which leaves nothing to build a second from. */
export async function readUndo(
  actor: CompanyAuthor,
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
  { actor, requestKey }: { actor: CompanyCaller; requestKey?: string },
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
  { organizationId }: CompanyCaller,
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

export async function prepareChanges(actor: CompanyAuthor, { proposals }: Submission) {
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
  actor: CompanyAuthor,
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

  if (!byHand && (await hasTooManyWaiting(db, actor))) {
    return { status: "tooManyWaiting" };
  }

  // Once nothing else stops them, so a refused change leaves no pictures behind.
  const proposals = await submission.cut?.();
  const ready = proposals ? await prepareChanges(actor, { proposals }) : prepared;

  if (ready.status !== "ready") {
    return ready;
  }

  const changes = ready.fixes.flatMap(({ fix }) => fix.changes);
  const framed = findFramedPicture(changes);

  if (framed) {
    return {
      message: `attachment ${framed}: name it in attachment: { id, alt }, so what its frame leaves out is cut off.`,
      status: "invalid",
    };
  }

  const attached = listAttached(changes);
  const mixed = findMixedPicture(attached);

  if (mixed) {
    return {
      message: `attachment ${mixed}: a lesson everyone sees and one only your team sees can't share a picture. Attach it twice.`,
      status: "invalid",
    };
  }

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
    batch: ready.fixes,
    needsYes: !byHand,
    proposer: actor,
    requestKept: kept,
    requestKey,
    scope: companyScope(actor),
  });

  return "batchId" in stored ? { batchId: stored.batchId, status: "stored" } : stored;
}
