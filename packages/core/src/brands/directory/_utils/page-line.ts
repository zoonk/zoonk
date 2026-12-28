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
