"use client";

import { useAppLocale } from "@zoonk/learn/_utils/locale";
import { type FoundBrands, findBrandsAction } from "../../brands/find-brands-action";
import { useTypedSearch } from "../../lib/use-typed-search";

const NOTHING: FoundBrands = { brands: [], products: [] };

/** What we know by the name being typed, and nothing until it's for that very name. */
export function useFoundBrands(query: string): FoundBrands {
  const language = useAppLocale();

  const found = useTypedSearch({
    query,
    search: (words) => findBrandsAction({ language, query: words }),
  });

  return found?.words === query.trim() ? found.result : NOTHING;
}
