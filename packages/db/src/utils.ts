const MAX_QUERY_ITEMS = 100;

export function clampQueryItems(count: number): number {
  return Math.min(Math.max(count, 1), MAX_QUERY_ITEMS);
}

/**
 * Prisma hands `contains`, `startsWith` and `endsWith` to Postgres `LIKE` as written, where `_`
 * matches any character and `%` any run of them. Text from outside goes through this first, so
 * "ana_maria" finds only itself.
 */
export function escapeLike(text: string): string {
  return text.replaceAll(/[\\%_]/gu, String.raw`\$&`);
}
