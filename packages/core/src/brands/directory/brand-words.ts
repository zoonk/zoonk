import { normalizeForSearch } from "@zoonk/utils/string";

/** The folded words a search finds a brand by: its name and its products'. */
export function getBrandWords({
  name,
  productNames,
}: {
  name: string;
  productNames: readonly string[];
}): string {
  return normalizeForSearch([name, ...productNames].join(" "));
}
