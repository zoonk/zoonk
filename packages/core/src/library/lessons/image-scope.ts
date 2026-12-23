import { type LibraryVisibility } from "@zoonk/db";

export type ImageScope = "personal" | "shared" | null;

/** A guest's own lesson draws no pictures; a shared one does, whoever's request wrote it. */
export function getImageScope({
  owner,
  visibility,
}: {
  owner: { isAnonymous: boolean } | null;
  visibility: LibraryVisibility;
}): ImageScope {
  if (owner?.isAnonymous) {
    return null;
  }

  return visibility === "private" ? "personal" : "shared";
}
