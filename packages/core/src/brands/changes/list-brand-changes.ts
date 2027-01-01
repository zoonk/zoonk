import "server-only";
import { BRAND_READ_SCOPE } from "@zoonk/auth/brand-access-contract";
import { type ContentFixStatus, type ContentFixUnit, type SQL, db, sql } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { cacheTag } from "next/cache";
import { brandTeamTag } from "../../cache/tags";
import { DASHBOARD_CLIENT } from "../../companies/company-caller";
import { type CompanyAuthor, getCompanyEditor } from "../../companies/get-company-editor";
import { AUTHOR, nameAuthors } from "../../companies/name-authors";
import { withoutTeamOnly } from "../../content-fixes/_utils/team-only-batches";
import { contentFixChangesSchema } from "../../content-fixes/contract";
import { type BrandRefusal } from "../_utils/brand-actor";
import { canGoBack } from "./_utils/can-undo";
import {
  type ChangeKind,
  type ChangedSetting,
  type ChangedWords,
  readChangeKind,
  readChangedSetting,
  readChangedWords,
} from "./_utils/changed-words";
import { createdTitle } from "./_utils/created-title";
import { lacksPlan, toFixes } from "./_utils/plan-needed";
import { loadReviewNames } from "./_utils/review-names";
import { getReviewUrl } from "./review-url";

const PAGE_SIZE = 30;

export type BrandChangeRow = {
  at: Date;
  /** Null for a change Zoonk's staff made to a wrong fact. */
  batchId: string | null;
  /** Some of it is live and can go back to what it was, on the plan the company has. */
  canUndo: boolean;
  /** Everything it changed, by name; null for the page or the company's own details. */
  changed: { title: string | null; unit: ContentFixUnit }[];
  decider: string | null;
  /** The first text it changed; null for something new, or one that changes no words, such as an order. */
  firstWords: ChangedWords | null;
  id: string;
  isYours: boolean;
  /** What happened to the thing itself; null for one that only changes words. */
  kind: ChangeKind | null;
  proposer: { image: string | null; name: string } | null;
  reason: string;
  reviewUrl: string | null;
  /** What it changed when that isn't a text, such as whether a job is open. */
  setting: ChangedSetting | null;
  statuses: ContentFixStatus[];
  undone: boolean;
  /** The tool that proposed it, such as Claude; null for a person's own edit. */
  via: string | null;
};

const include = {
  with: {
    decider: { ...AUTHOR },
    proposer: { ...AUTHOR },
    revertedBy: { columns: { id: true }, where: { status: "applied" } },
  },
} as const;

/** What staff changed in this company's content shows in its history too, as Zoonk's. */
function toOwnUnitSql(organizationId: string): SQL {
  const id = sql`${organizationId}::uuid`;

  return sql`(fix.organization_id IS NULL AND fix.status = 'applied' AND (
    fix.unit_id = ${id}
    OR EXISTS (SELECT 1 FROM courses row WHERE row.id = fix.unit_id AND row.organization_id = ${id})
    OR EXISTS (SELECT 1 FROM library_chapters row WHERE row.id = fix.unit_id AND row.organization_id = ${id})
    OR EXISTS (SELECT 1 FROM library_lessons row WHERE row.id = fix.unit_id AND row.organization_id = ${id})
    OR EXISTS (SELECT 1 FROM items row WHERE row.id = fix.unit_id AND row.organization_id = ${id})
    OR EXISTS (SELECT 1 FROM products row WHERE row.id = fix.unit_id AND row.organization_id = ${id})
    OR EXISTS (SELECT 1 FROM brand_pages row WHERE row.id = fix.unit_id AND row.organization_id = ${id})
  ))`;
}

type Listing = { after?: string; show: "history" | "waiting" };

type FoundBatch = { batchId: string; fixIds: string[]; id: string };

/** One row per batch, by its newest fix, so a page never splits or repeats one. */
function findNewest({ after, organizationId, show }: Listing & { organizationId: string }) {
  const own = sql`fix.organization_id = ${organizationId}::uuid`;

  const shown =
    show === "waiting"
      ? sql`${own} AND fix.status IN ('approved', 'proposed')`
      : sql`(${own} AND fix.status NOT IN ('approved', 'proposed')) OR ${toOwnUnitSql(organizationId)}`;

  const before = after && isUuid(after) ? sql`WHERE newest.id < ${after}::uuid` : sql``;

  return db
    .execute<FoundBatch>(sql`
    SELECT newest.batch_id::text AS "batchId", newest.id::text AS id, newest.fix_ids AS "fixIds" FROM (
      SELECT fix.batch_id, (array_agg(fix.id ORDER BY fix.id DESC))[1] AS id,
        array_agg(fix.id::text) AS fix_ids
      FROM content_fixes fix WHERE ${shown} GROUP BY fix.batch_id
    ) newest ${before} ORDER BY newest.id DESC LIMIT ${PAGE_SIZE + 1}`)
    .then(({ rows }) => rows);
}

/** A full page of what this person or tool may see: one left out makes room for the next. */
async function findShown(actor: CompanyAuthor, { after, show }: Listing): Promise<FoundBatch[]> {
  const found = await findNewest({ after, organizationId: actor.organizationId, show });
  const shown = await withoutTeamOnly(found, actor);
  const last = found.at(-1);

  return found.length <= PAGE_SIZE || shown.length > PAGE_SIZE || !last
    ? shown
    : [...shown, ...(await findShown(actor, { after: last.id, show }))].slice(0, PAGE_SIZE + 1);
}

async function readVia(clientIds: readonly string[]): Promise<Map<string, string>> {
  const clients = await db.query.oauthClients.findMany({
    columns: { clientId: true, name: true },
    where: { clientId: { in: [...new Set(clientIds)] } },
  });

  return new Map(clients.flatMap(({ clientId, name }) => (name ? [[clientId, name]] : [])));
}

/**
 * A company's changes, newest first: what waits for someone, or everything that happened. Its
 * whole team reads them, a company that stopped paying included.
 */
export async function listBrandChanges({
  after,
  organizationId,
  show,
}: {
  after?: string;
  organizationId?: string;
  show: "history" | "waiting";
}): Promise<BrandRefusal | { changes: BrandChangeRow[]; next: string | null; status: "ready" }> {
  "use cache: private";

  const actor = await getCompanyEditor({
    organizationId,
    role: "member",
    toolScope: BRAND_READ_SCOPE,
  });

  if (actor.status !== "ready") {
    return actor;
  }

  cacheTag(brandTeamTag(actor.organizationId));

  const company = actor.organizationId;
  const found = await findShown(actor, { after, show });
  const firsts = found.slice(0, PAGE_SIZE);

  const fixes = await db.query.contentFixes.findMany({
    ...include,
    orderBy: { id: "asc" },
    where: {
      OR: [{ organizationId: company }, { id: { in: firsts.flatMap((batch) => batch.fixIds) } }],
      batchId: { in: firsts.map((batch) => batch.batchId) },
    },
  });

  const read = fixes.map((fix) => ({
    ...fix,
    changes: contentFixChangesSchema.parse(fix.changes),
  }));

  const batches = firsts.map(({ batchId, id }) => ({
    batch: read.filter((fix) => fix.batchId === batchId),
    batchId,
    id,
  }));

  const [names, clients, paidOnly, authors] = await Promise.all([
    loadReviewNames({
      changes: read.flatMap((fix) => fix.changes),
      organizationId: company,
      units: fixes,
      viewer: actor,
    }),
    readVia(fixes.map((fix) => fix.proposerClientId)),
    Promise.all(batches.map(({ batch }) => lacksPlan(actor, toFixes(batch)))),
    nameAuthors(
      actor,
      fixes.flatMap(({ decider, proposer }) => [decider, proposer]),
    ),
  ]);

  const changes = batches.flatMap(({ batch, batchId, id }, index) => {
    const [first] = batch;

    if (!first) {
      return [];
    }

    const isStaff = first.organizationId === null;
    const stored = batch.flatMap((fix) => fix.changes);
    const kind = readChangeKind(stored, names);

    return [
      {
        at: first.decidedAt ?? first.createdAt,
        batchId: isStaff ? null : batchId,
        canUndo:
          !isStaff &&
          canGoBack(stored) &&
          paidOnly[index] === false &&
          batch.some((fix) => fix.status === "applied" && fix.revertedBy.length === 0),
        changed: batch.map((fix) => ({
          title: names.titles.get(fix.unitId) ?? createdTitle(fix.changes),
          unit: fix.unit,
        })),
        decider: isStaff ? null : (authors.get(first.deciderId)?.name ?? null),
        firstWords: kind === "created" ? null : (readChangedWords(stored, names)[0] ?? null),
        id,
        isYours: first.proposerId === actor.userId,
        kind,
        proposer: isStaff ? null : (authors.get(first.proposerId) ?? null),
        reason: isStaff ? "" : first.reason,
        reviewUrl: isStaff ? null : getReviewUrl({ ...actor, batchId }),
        setting: readChangedSetting(stored, names),
        statuses: [...new Set(batch.map((fix) => fix.status))],
        undone: batch.every((fix) => fix.revertedBy.length > 0),
        via:
          first.proposerClientId === DASHBOARD_CLIENT || isStaff
            ? null
            : (clients.get(first.proposerClientId) ?? null),
      },
    ];
  });

  return {
    changes,
    next: found.length > PAGE_SIZE ? (firsts.at(-1)?.id ?? null) : null,
    status: "ready",
  };
}
