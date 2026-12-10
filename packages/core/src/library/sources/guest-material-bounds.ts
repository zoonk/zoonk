import { type ParsedDocument } from "./parse-document";

const BYTES_PER_MB = 1024 * 1024;
const GUEST_MAX_UPLOAD_MB = 5;

/**
 * A guest's trial material: one photo or one page, small enough to read cheaply. Accounts keep the
 * full limits. A file past them is refused whole, never cut, so the guest keeps their draft.
 */
export const GUEST_MAX_UPLOAD_BYTES = GUEST_MAX_UPLOAD_MB * BYTES_PER_MB;

const GUEST_MAX_PAGES = 1;
export const GUEST_MAX_CHARACTERS = 12_000;

export type GuestMaterialBound = "characters" | "pages";

/** What a guest's material exceeds, read from the whole document, or null when it fits. */
export function findGuestMaterialBound(
  parsed: Pick<ParsedDocument, "pages" | "text" | "visualPages">,
): GuestMaterialBound | null {
  const pages = Math.max(parsed.pages ?? 0, parsed.visualPages?.length ?? 0);

  if (pages > GUEST_MAX_PAGES) {
    return "pages";
  }

  return (parsed.text?.length ?? 0) > GUEST_MAX_CHARACTERS ? "characters" : null;
}
