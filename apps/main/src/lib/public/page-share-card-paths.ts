import { COURSE_CATEGORIES } from "@zoonk/utils/categories";
import { MARKETING_PATHS } from "./marketing-pages.ts";

/**
 * Every public page with a card of its own, by its path: the card is served at `/share-card` + it.
 * `pnpm perf:check` reads this list too, so nothing here may need Next.js.
 */
export const PAGE_SHARE_CARD_PATHS: readonly string[] = [
  ...MARKETING_PATHS,
  "/pricing",
  "/download",
  "/brands",
  "/courses",
  ...COURSE_CATEGORIES.map((category) => `/courses/${category}`),
];
