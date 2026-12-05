export type ImageScope = "personal" | "shared" | null;

/** A guest's own lesson draws no pictures; a shared one does, whoever's request wrote it. */
export function getImageScope({
  owner,
  ownerId,
}: {
  owner: { isAnonymous: boolean } | null;
  ownerId: string | null;
}): ImageScope {
  if (owner?.isAnonymous) {
    return null;
  }

  return ownerId ? "personal" : "shared";
}
