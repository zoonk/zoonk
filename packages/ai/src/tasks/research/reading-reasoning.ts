import { type Reasoning } from "../../provider-options";
import { type ResearchDocument } from "./research-documents";

/**
 * Shorter documents read at low reasoning: at the default, even a teacher's one-page notes can take
 * minutes. A file whose text wasn't extracted can't be sized, so it reads at the default.
 */
const SHORT_READING_CHARS = 20_000;
const PHOTO_CHARS = 3000;

function estimateReadingChars(documents: readonly ResearchDocument[]): number | null {
  return documents.reduce<number | null>((total, document) => {
    if (total === null) {
      return null;
    }

    if (document.text !== null) {
      return total + document.text.length;
    }

    return document.file?.mediaType.startsWith("image/") ? total + PHOTO_CHARS : null;
  }, 0);
}

export function getReadingReasoning({
  documents,
  reasoning,
}: {
  documents: readonly ResearchDocument[];
  reasoning?: Reasoning;
}): Reasoning | undefined {
  if (reasoning) {
    return reasoning;
  }

  const chars = estimateReadingChars(documents);
  return chars !== null && chars <= SHORT_READING_CHARS ? "low" : undefined;
}
