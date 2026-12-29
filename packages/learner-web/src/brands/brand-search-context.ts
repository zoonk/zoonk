"use client";

import { getBrandWords } from "@zoonk/core/brands/directory/brand-words";
import { normalizeString } from "@zoonk/utils/string";
import { createContext, use } from "react";

/** What's typed over the brands, which filters the ones the reader follows too. */
export const BrandSearchContext = createContext("");

/** Each word someone types has to be in the name of the brand or of something it makes. */
export function useIsFound() {
  const words = normalizeString(use(BrandSearchContext));

  return (brand: { name: string; productNames: readonly string[] }) =>
    getBrandWords(brand).includes(words);
}
