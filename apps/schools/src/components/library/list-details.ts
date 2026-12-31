import { type LibraryPage } from "@zoonk/core/schools/library/get-library";
import { readName } from "@zoonk/core/schools/places/read-name";

/** What a paper says it's for: the class's grade, and the code or the topic. */
export function listDetails({
  page: { item, track },
  written,
}: {
  page: LibraryPage;
  /** The language what's printed is in. */
  written: string;
}): string[] {
  return [
    track ? readName({ language: written, languages: [written], name: track.gradeName }) : "",
    item.code ?? item.title,
  ].filter(Boolean);
}
