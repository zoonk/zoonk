import { normalizeString } from "@zoonk/utils/string";

/** One company's problems in one language never share it, so the same words are the same problem. */
export function getProblemKey(title: string): string {
  return normalizeString(title);
}
