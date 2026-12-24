import { type Filter } from "@zoonk/db";

/** A company's page that's written in this language. */
export function offersLanguage(language: string): Filter<"BrandSite"> {
  return (site, { fns }) =>
    fns.raw`${language}::text = ANY(${site.languages})`.returns("pg/bool@1");
}
