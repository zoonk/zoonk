import "server-only";
import { type Filter, type LibraryVisibility, db } from "@zoonk/db";
import { listUnopened } from "../../brands/academy/list-unopened";
import { getLearnerScope } from "../../learner/_utils/learner-scope";
import { type PrivateTo } from "../private-to";
import { teamRowsVisibleTo } from "./content-organization";
import { type ContentKind, findMadeHere } from "./made-here";

type VisibleRow = {
  organizationId: string | null;
  ownerId: string | null;
  visibility: LibraryVisibility;
};

type Viewer = {
  id: string | null;
  /** The companies whose team they're on. */
  memberOf?: ReadonlySet<string>;
};

function isTeamRow(row: VisibleRow): boolean {
  return row.visibility === "private" && row.ownerId === null && Boolean(row.organizationId);
}

/** Private content is its owner's or, with no owner, its organization's members'. */
export function isVisibleTo({ row, viewer }: { row: VisibleRow; viewer: Viewer }): boolean {
  if (row.visibility === "public") {
    return true;
  }

  return isTeamRow(row)
    ? Boolean(row.organizationId && viewer.memberOf?.has(row.organizationId))
    : viewer.id !== null && row.ownerId === viewer.id;
}

/** Reads membership fresh, so leaving a team ends what its rows show at once. */
export async function loadRowsViewer({
  rows,
  viewerId,
}: {
  rows: readonly VisibleRow[];
  viewerId: string | null;
}): Promise<Viewer> {
  const organizationIds = [
    ...new Set(rows.filter((row) => isTeamRow(row)).flatMap((row) => row.organizationId ?? [])),
  ];

  if (!viewerId || organizationIds.length === 0) {
    return { id: viewerId };
  }

  const members = await db.query.members.findMany({
    columns: { organizationId: true },
    where: { organizationId: { in: [...organizationIds] }, userId: viewerId },
  });

  return { id: viewerId, memberOf: new Set(members.map((member) => member.organizationId)) };
}

/** Rows only one learner can own, such as an exam read from their uploads. */
export function ownedRowsVisibleTo(viewerId: string | null) {
  return (
    viewerId ? { OR: [{ visibility: "public" }, { ownerId: viewerId }] } : { visibility: "public" }
  ) satisfies Filter<"examBlueprints">;
}

export function libraryRowsVisibleTo(viewerId: string | null) {
  return (
    viewerId
      ? {
          OR: [
            { visibility: "public" },
            { ownerId: viewerId },
            { ownerId: { isNull: true }, ...teamRowsVisibleTo(viewerId) },
          ],
        }
      : { visibility: "public" }
  ) satisfies Filter<"chapters">;
}

/** The rows content written for these readers may be built from: everyone's and their own. */
export function libraryRowsFor({ ownerId, teamId }: PrivateTo) {
  const shared = { visibility: "public" } satisfies Filter<"lessons">;

  if (ownerId) {
    return { OR: [shared, { ownerId }] } satisfies Filter<"lessons">;
  }

  return (
    teamId ? { OR: [shared, { organizationId: teamId, ownerId: { isNull: true } }] } : shared
  ) satisfies Filter<"lessons">;
}

type OpenedRow = VisibleRow & { id: string };

export async function canViewLibraryRow(row: OpenedRow, kind: ContentKind): Promise<boolean> {
  const [visible] = await filterVisibleLibraryRows([row], kind);
  return visible !== undefined;
}

export function filterPublicLibraryRows<T extends VisibleRow>(rows: readonly T[]): Promise<T[]> {
  return Promise.resolve(rows.filter((row) => row.visibility === "public"));
}

/** Each row with who may read it now: until a company's academy is live, what it has is its team's. */
async function withReaders<T extends OpenedRow>(
  rows: readonly T[],
  kind: ContentKind,
): Promise<{ readers: VisibleRow; row: T }[]> {
  const unopened = await listUnopened({
    kind,
    rows: rows.flatMap(({ id, organizationId, visibility }) =>
      visibility === "public" && organizationId ? [{ id, organizationId }] : [],
    ),
  });

  return rows.map((row) => ({
    readers: unopened.has(row.id)
      ? { organizationId: row.organizationId, ownerId: null, visibility: "private" }
      : row,
    row,
  }));
}

/** Apply after the shared cache: cached rows are not filtered for a particular viewer. */
export async function filterVisibleLibraryRows<T extends OpenedRow>(
  rows: readonly T[],
  kind: ContentKind,
): Promise<T[]> {
  const read = await withReaders(rows, kind);

  if (read.every(({ readers }) => readers.visibility === "public")) {
    return [...rows];
  }

  const learner = await getLearnerScope();

  const viewer = await loadRowsViewer({
    rows: read.map(({ readers }) => readers),
    viewerId: learner?.userId ?? null,
  });

  const visible = read.flatMap(({ readers, row }) =>
    isVisibleTo({ row: readers, viewer }) ? [row] : [],
  );

  if (!learner?.organizationId) {
    return visible;
  }

  const { organizationId } = learner;
  const isOwn = (row: T) => row.visibility === "private" && !row.organizationId;
  const ids = visible.filter((row) => isOwn(row)).map((row) => row.id);
  const madeHere = await findMadeHere({ ids, kind, learner });

  return visible.filter((row) =>
    isOwn(row)
      ? madeHere.has(row.id)
      : row.visibility === "public" || row.organizationId === organizationId,
  );
}
