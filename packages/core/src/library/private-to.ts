import { type Course, type LibraryVisibility } from "@zoonk/db";

/**
 * Who alone may read private content: one learner or, with no owner, the team of the company
 * `teamId`. With neither, everyone shares it.
 */
export type PrivateTo = { ownerId: string | null; teamId: string | null };

export const EVERYONE: PrivateTo = { ownerId: null, teamId: null };

export function onlyLearner(ownerId: string): PrivateTo {
  return { ownerId, teamId: null };
}

/**
 * A row, whose `visibility` says whether it's private, or who alone may read what isn't saved yet.
 * Content with neither doesn't compile: whether an AI provider may train on it, and where its files
 * are kept, is decided from this.
 */
export type PrivateScope = PrivateTo | { visibility: LibraryVisibility };

export function isPrivateScope(scope: PrivateScope): boolean {
  const isPrivateRow = "visibility" in scope && scope.visibility === "private";
  return isPrivateRow || ("ownerId" in scope && getPrivateReaderId(scope) !== null);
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
export function toPrivateColumns({ ownerId, teamId }: PrivateTo): PrivateRow {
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
