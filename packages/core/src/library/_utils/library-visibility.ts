import "server-only";
import { type LibraryVisibility, prisma } from "@zoonk/db";
import { getLearnerSession } from "../../users/get-session";
import { type PrivateTo } from "../private-to";
import { teamRowsVisibleTo } from "./content-organization";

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

  const members = await prisma.member.findMany({
    select: { organizationId: true },
    where: { organizationId: { in: organizationIds }, userId: viewerId },
  });

  return { id: viewerId, memberOf: new Set(members.map((member) => member.organizationId)) };
}

/** Rows only one learner can own, such as an exam read from their uploads. */
export function ownedRowsVisibleTo(viewerId: string | null) {
  return viewerId
    ? { OR: [{ visibility: "public" as const }, { ownerId: viewerId }] }
    : { visibility: "public" as const };
}

export function libraryRowsVisibleTo(viewerId: string | null) {
  return viewerId
    ? {
        OR: [
          { visibility: "public" as const },
          { ownerId: viewerId },
          { ownerId: null, ...teamRowsVisibleTo(viewerId) },
        ],
      }
    : { visibility: "public" as const };
}

/** The rows content written for these readers may be built from: everyone's and their own. */
export function libraryRowsFor({ ownerId, teamId }: PrivateTo) {
  const shared = { visibility: "public" as const };

  if (ownerId) {
    return { OR: [shared, { ownerId }] };
  }

  return teamId ? { OR: [shared, { organizationId: teamId, ownerId: null }] } : shared;
}

export async function canViewLibraryRow(row: VisibleRow): Promise<boolean> {
  const [visible] = await filterVisibleLibraryRows([row]);
  return visible !== undefined;
}

export function filterPublicLibraryRows<T extends VisibleRow>(rows: readonly T[]): Promise<T[]> {
  return Promise.resolve(rows.filter((row) => row.visibility === "public"));
}

/** Apply after the shared cache: cached rows are not filtered for a particular viewer. */
export async function filterVisibleLibraryRows<T extends VisibleRow>(
  rows: readonly T[],
): Promise<T[]> {
  if (rows.every((row) => row.visibility === "public")) {
    return [...rows];
  }

  const session = await getLearnerSession();
  const organizationId = session?.site?.organizationId;
  const viewer = await loadRowsViewer({ rows, viewerId: session?.user.id ?? null });

  if (organizationId) {
    return rows.filter(
      (row) =>
        (row.visibility === "public" ||
          row.organizationId === organizationId ||
          (!row.organizationId && row.ownerId === viewer.id)) &&
        isVisibleTo({ row, viewer }),
    );
  }

  return rows.filter((row) => isVisibleTo({ row, viewer }));
}
