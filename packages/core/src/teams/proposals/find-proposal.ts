import "server-only";
import { createHash } from "node:crypto";
import { type ContentFix, type TransactionClient } from "@zoonk/db";
import { type StoredChange, contentFixChangesSchema } from "../../content-fixes/contract";
import { type SystemDb, systemDb } from "../access/system-db";
import { type ProposalPayload, payloadSchema } from "./proposal-contract";

type Row = NonNullable<Awaited<ReturnType<SystemDb["teamsProposal"]["findFirst"]>>>;
type ReadFix = Omit<ContentFix, "changes"> & { changes: StoredChange[] };

/** Something in a proposal somebody opens before saying yes: a lesson, a change or a conversation. */
type Part = {
  /** The change it's in. Null for a conversation, which goes beside the lessons. */
  fixId: string | null;
  id: string;
  /** A lesson with no screens yet, which only we could write. */
  isUnwritten: boolean;
  /** Which lesson of a new course it is, in order. Null for a change to something that's there. */
  place: number | null;
  title: string | null;
};

export type Proposal = Omit<Row, "payload"> & {
  fixes: ReadFix[];
  parts: Part[];
  payload: ProposalPayload;
};

function listFixParts({ changes, id }: ReadFix): Part[] {
  const parts = changes.flatMap((change): Part[] => {
    if (change.op === "create" && change.model === "Course") {
      return change.row.chapters
        .flatMap(({ lessons }) => lessons)
        .map((lesson, place) => ({
          fixId: id,
          id: lesson.id,
          isUnwritten: !lesson.written,
          place,
          title: lesson.title,
        }));
    }

    return change.op === "setScreens"
      ? [{ fixId: id, id: change.id, isUnwritten: false, place: null, title: null }]
      : [{ fixId: id, id, isUnwritten: false, place: null, title: null }];
  });

  return [...new Map(parts.map((part) => [part.id, part])).values()];
}

function toProposal(row: Row, stored: readonly ContentFix[]): Proposal {
  const fixes = stored.map((fix) => ({
    ...fix,
    changes: contentFixChangesSchema.parse(fix.changes),
  }));

  const payload = payloadSchema.parse(row.payload);
  const { situation } = payload;

  return {
    ...row,
    fixes,
    parts: [
      ...fixes.flatMap((fix) => listFixParts(fix)),
      ...(situation
        ? [
            {
              fixId: null,
              id: row.id,
              isUnwritten: false,
              place: null,
              title: situation.page.title,
            },
          ]
        : []),
    ],
    payload,
  };
}

/** Each with its lessons and what it asks, read together. The rows are one company's. */
export async function readProposals(
  tx: TransactionClient,
  { organizationId, rows }: { organizationId: string; rows: readonly Row[] },
): Promise<Proposal[]> {
  const batchIds = rows.flatMap(({ batchId }) => batchId ?? []);

  const stored =
    batchIds.length > 0
      ? await tx.contentFix.findMany({
          orderBy: { id: "asc" },
          where: { batchId: { in: batchIds }, organizationId },
        })
      : [];

  const byBatch = Map.groupBy(stored, ({ batchId }) => batchId);
  return rows.map((row) => toProposal(row, byBatch.get(row.batchId ?? "") ?? []));
}

/** What an AI asked for, by its own id or its lessons' batch. Null when it isn't this company's. */
export async function findProposal(
  tx: TransactionClient,
  { id, organizationId }: { id: string; organizationId: string },
): Promise<Proposal | null> {
  const row = await systemDb(tx, organizationId).teamsProposal.findFirst({
    where: { OR: [{ id }, { batchId: id }] },
  });

  const [proposal = null] = row ? await readProposals(tx, { organizationId, rows: [row] }) : [];
  return proposal;
}

/** Everything a yes covers, and whose yes it is. Anything else than what they read has another one. */
export function digestProposal(
  { fixes, id, organizationId, payload }: Proposal,
  { userId }: { userId: string },
): string {
  const shown = fixes
    .filter(({ status }) => status === "proposed")
    .map(({ changes, effects, id: fixId, media }) => ({ changes, effects, id: fixId, media }));

  return createHash("sha256")
    .update(JSON.stringify(["teams-proposal", organizationId, userId, id, shown, payload]))
    .digest("base64url");
}

/** Why nobody can say yes to it yet. `media`: its pictures aren't made. `unread`: somebody has to open all of it. */
export function findProposalProblem({
  fixes,
  openedIds,
  parts,
  state,
}: Proposal): "closed" | "media" | "unread" | null {
  const opened = new Set(openedIds);

  if (state !== "waiting") {
    return "closed";
  }

  if (fixes.some(({ mediaOwedAt, mediaUnconfirmed }) => mediaOwedAt !== null || mediaUnconfirmed)) {
    return "media";
  }

  return parts.every(({ id }) => opened.has(id)) ? null : "unread";
}

/** The course its lessons make, when they make one. */
export function findNewCourse({ fixes }: Pick<Proposal, "fixes">): string | null {
  const courses = fixes.flatMap(({ changes }) =>
    changes.flatMap((change) =>
      change.op === "create" && change.model === "Course" ? [change.id] : [],
    ),
  );

  return courses.length === 1 ? (courses[0] ?? null) : null;
}
