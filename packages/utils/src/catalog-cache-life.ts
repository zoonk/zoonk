type CacheLifeProfile = { expire?: number; revalidate: number; stale: number };

/**
 * Main's public course, chapter and lesson pages are ISR pages that live as long as their shortest
 * read, and every app's content write reaches Main, so Main keeps core's `catalog` reads as long as
 * Next's `max` profile: content rarely changes, and a release starts Vercel's ISR cache over anyway.
 *
 * @public
 */
export const mainCatalogCacheLife = {
  catalog: { expire: 31_536_000, revalidate: 2_592_000, stale: 300 },
} satisfies Record<string, CacheLifeProfile>;

/**
 * Only Main hears other apps' writes, so every other app keeps `catalog` reads for Next's default.
 *
 * @public
 */
export const appCatalogCacheLife = { catalog: { revalidate: 900, stale: 300 } } satisfies Record<
  string,
  CacheLifeProfile
>;
