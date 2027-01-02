import { replaceEmDashes } from "@zoonk/utils/em-dashes";
import { mapJsonStrings } from "@zoonk/utils/json";
import { dropNullCharacters } from "@zoonk/utils/string";

const malformedJsonBackslashEscape = "\u00005c";

/** A model that means "\\" can write U+0000 and "5c". Any other U+0000 says nothing. */
export function repairNullCharacters(text: string): string {
  return dropNullCharacters(text.replaceAll(malformedJsonBackslashEscape, "\\"));
}

export function normalizeStepContentValue(value: unknown): unknown {
  return mapJsonStrings(value, (text) => replaceEmDashes(repairNullCharacters(text)));
}
