import { type Course, type LibraryVisibility } from "@zoonk/db";

/**
 * Who alone may read private content: one learner or, with no owner, the team of the company
 * `teamId`. With neither, everyone shares it.
 */
export type PrivateTo = { ownerId: string | null; teamId?: string | null };

/** Who a row's content is private to, or the row itself, whose `visibility` says it. */
export type PrivateScope = PrivateTo & { visibility?: LibraryVisibility };

export function isPrivateScope({ ownerId, teamId, visibility }: PrivateScope): boolean {
  return Boolean(ownerId ?? teamId) || visibility === "private";
}

type PrivateRow = {
  organizationId: string | null;
  ownerId: string | null;
  visibility: LibraryVisibility;
};

/** Its reader's id: what private keys and folders are named by. Null when everyone shares it. */
export function getPrivateReaderId({ ownerId, teamId }: PrivateTo): string | null {
  return ownerId ?? teamId ?? null;
}

export function toPrivateTo({ organizationId, ownerId, visibility }: PrivateRow): PrivateTo {
  return visibility === "private"
    ? { ownerId, teamId: ownerId ? null : organizationId }
    : { ownerId: null, teamId: null };
}

/** The columns of a skill, picture or source only these readers may open. */
export function toPrivateColumns({ ownerId, teamId = null }: PrivateTo): PrivateRow {
  return {
    organizationId: ownerId ? null : teamId,
    ownerId,
    visibility: ownerId || teamId ? "private" : "public",
  };
}

export type CourseReaders = Pick<Course, "organizationId" | "userId" | "visibility">;

/** A course belongs to a person or a company, so its readers come from different columns. */
export function toCourseReaders({ organizationId, userId, visibility }: CourseReaders): PrivateTo {
  return toPrivateTo({ organizationId, ownerId: userId, visibility });
}
