import { offersLanguage } from "./offered-language";

/** What a brand's row and its page both read of it: its line, and whether it's hiring. */
export const pageFactsIn = (language: string) =>
  ({
    brandOpenings: { columns: { id: true }, limit: 1, where: { status: "open" } },
    brandPages: {
      columns: { line: true },
      where: { language, organization: offersLanguage(language) },
    },
  }) as const;

/** What a brand offers in one sentence. A page without its own yet says it of its first product. */
export function getPageLine({
  page,
  products,
}: {
  page: { line: string | null } | undefined;
  products: readonly { line: string | null }[];
}): string | null {
  return page?.line ?? products.find(({ line }) => line !== null)?.line ?? null;
}
