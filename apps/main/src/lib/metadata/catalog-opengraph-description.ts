import { shortenAtWord } from "@zoonk/utils/string";

const MAX_DESCRIPTION_LENGTH = 180;

export function getCatalogImageDescription({
  description,
  language,
}: {
  description?: string | null;
  language: string;
}): string {
  return shortenAtWord({ language, maxLength: MAX_DESCRIPTION_LENGTH, text: description ?? "" });
}
