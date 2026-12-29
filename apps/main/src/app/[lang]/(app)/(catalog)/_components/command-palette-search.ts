import { normalizeString } from "@zoonk/utils/string";
import { type PaletteGroup, type PaletteItem } from "./command-palette-items";

export function getVisiblePaletteGroups({
  groups,
  query,
}: {
  groups: PaletteGroup[];
  query: string;
}) {
  return groups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) =>
        matchesPaletteSearch({ query, value: getPaletteItemSearchValue(item) }),
      ),
    }))
    .filter((group) => group.items.length > 0);
}

/** A command's detail describes its destination: searching the next block's name must keep Continue available. */

export function getPaletteItemSearchValue(item: PaletteItem) {
  return [item.searchValue, "meta" in item ? item.meta : undefined].filter(Boolean).join(" ");
}

/** Accent-insensitive, as the catalog search is. */
export function matchesPaletteSearch({ query, value }: { query: string; value: string }) {
  const normalizedQuery = normalizeString(query.trim());

  if (!normalizedQuery) {
    return true;
  }

  return normalizeString(value).includes(normalizedQuery);
}
