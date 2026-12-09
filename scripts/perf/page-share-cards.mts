import { MARKETING_PATHS } from "../../apps/main/src/lib/public/marketing-pages.ts";
import { COURSE_CATEGORIES } from "../../packages/utils/src/categories.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";

export const PAGE_SHARE_CARDS = "/[lang]/share-card/[...page]";

/** The cards `PAGE_SHARE_CARD_PATHS` in Main's `page-opengraph-image` lists, in every locale. */
export function getPageShareCardPaths(): string[] {
  const pages = [
    ...MARKETING_PATHS,
    "/pricing",
    "/courses",
    ...COURSE_CATEGORIES.map((category) => `/courses/${category}`),
  ];

  return SUPPORTED_LOCALES.flatMap((locale) => pages.map((page) => `/${locale}/share-card${page}`));
}
