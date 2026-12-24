import "server-only";
import { type Filter, type IdValue, type LibraryVisibility, and, or, prisma } from "@zoonk/db";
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

  const members = await prisma.orm.public.Member.where((row) =>
    and(row.organizationId.in(organizationIds), row.userId.eq(viewerId)),
  )
    .select("organizationId")
    .all();

  return { id: viewerId, memberOf: new Set(members.map((member) => member.organizationId)) };
}

type OwnedRow = Pick<Parameters<Filter<"Skill">>[0], "ownerId" | "visibility">;

type LibraryRow = OwnedRow &
  Pick<Parameters<Filter<"Skill">>[0], "organization" | "organizationId">;

/** Rows only one learner can own, such as an exam read from their uploads. */
export function ownedRowsVisibleTo(viewerId: string | null) {
  return (row: OwnedRow) =>
    viewerId
      ? or(row.visibility.eq("public"), row.ownerId.eq(viewerId))
      : row.visibility.eq("public");
}

export function libraryRowsVisibleTo(viewerId: IdValue | null) {
  return (row: LibraryRow) =>
    viewerId
      ? or(
          row.visibility.eq("public"),
          row.ownerId.eq(viewerId),
          and(row.ownerId.isNull(), teamRowsVisibleTo(viewerId)(row)),
        )
      : row.visibility.eq("public");
}

/** The rows content written for these readers may be built from: everyone's and their own. */
export function libraryRowsFor({ ownerId, teamId }: PrivateTo) {
  return (row: LibraryRow) => {
    const shared = row.visibility.eq("public");

    if (ownerId) {
      return or(shared, row.ownerId.eq(ownerId));
    }

    return teamId ? or(shared, and(row.organizationId.eq(teamId), row.ownerId.isNull())) : shared;
  };
}

type OpenedRow = VisibleRow & { id: string };

export async function canViewLibraryRow(row: OpenedRow, kind: ContentKind): Promise<boolean> {
  const [visible] = await filterVisibleLibraryRows([row], kind);
  return visible !== undefined;
}

export function filterPublicLibraryRows<T extends VisibleRow>(rows: readonly T[]): Promise<T[]> {
  return Promise.resolve(rows.filter((row) => row.visibility === "public"));
}

/** Apply after the shared cache: cached rows are not filtered for a particular viewer. */
export async function filterVisibleLibraryRows<T extends OpenedRow>(
  rows: readonly T[],
  kind: ContentKind,
): Promise<T[]> {
  if (rows.every((row) => row.visibility === "public")) {
    return [...rows];
  }

  const learner = await getLearnerScope();
  const viewer = await loadRowsViewer({ rows, viewerId: learner?.userId ?? null });
  const visible = rows.filter((row) => isVisibleTo({ row, viewer }));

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
