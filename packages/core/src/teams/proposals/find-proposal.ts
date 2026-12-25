import "server-only";
import { createHash } from "node:crypto";
import { type ContentFix, type TeamsProposal, type TransactionClient } from "@zoonk/db";
import { type StoredChange } from "../../content-fixes/contract";
import { systemDb } from "../access/system-db";
import { type ProposalPayload, payloadSchema } from "./proposal-contract";

type ReadFix = Omit<ContentFix, "changes"> & { changes: StoredChange[] };

type Part = {
  fixId: string | null;
  id: string;
  isUnwritten: boolean;
  place: number | null;
  title: string | null;
};

export type Proposal = Omit<TeamsProposal, "payload"> & {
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

/** Checking a stored change loads every kind of change there is, and most companies have none waiting. */
async function readFixes(stored: readonly ContentFix[]): Promise<ReadFix[]> {
  if (stored.length === 0) {
    return [];
  }

  const { contentFixChangesSchema } = await import("../../content-fixes/contract");
  return stored.map((fix) => ({ ...fix, changes: contentFixChangesSchema.parse(fix.changes) }));
}

function toProposal(row: TeamsProposal, fixes: ReadFix[]): Proposal {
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

export async function readProposals(
  tx: TransactionClient,
  { organizationId, rows }: { organizationId: string; rows: readonly TeamsProposal[] },
): Promise<Proposal[]> {
  const batchIds = rows.flatMap(({ batchId }) => batchId ?? []);

  const stored =
    batchIds.length > 0
      ? await tx.query.contentFixes.findMany({
          orderBy: { id: "asc" },
          where: { batchId: { in: [...batchIds] }, organizationId },
        })
      : [];

  const byBatch = Map.groupBy(await readFixes(stored), ({ batchId }) => batchId);
  return rows.map((row) => toProposal(row, byBatch.get(row.batchId ?? "") ?? []));
}

export async function findProposal(
  tx: TransactionClient,
  { id, organizationId }: { id: string; organizationId: string },
): Promise<Proposal | null> {
  const row = await systemDb(tx, organizationId).query.teamsProposals.findFirst({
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

/** `media`: its pictures aren't made. `unread`: somebody has to open all of it. */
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

export function findNewCourse({ fixes }: Pick<Proposal, "fixes">): string | null {
  const courses = fixes.flatMap(({ changes }) =>
    changes.flatMap((change) =>
      change.op === "create" && change.model === "Course" ? [change.id] : [],
    ),
  );

  return courses.length === 1 ? (courses[0] ?? null) : null;
}
