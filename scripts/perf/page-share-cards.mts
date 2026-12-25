import { PAGE_SHARE_CARD_PATHS } from "../../apps/main/src/lib/public/page-share-card-paths.ts";
import { SUPPORTED_LOCALES } from "../../packages/utils/src/locale.ts";

export const PAGE_SHARE_CARDS = "/[lang]/share-card/[...page]";

export function getPageShareCardPaths(): string[] {
  return SUPPORTED_LOCALES.flatMap((locale) =>
    PAGE_SHARE_CARD_PATHS.map((page) => `/${locale}/share-card${page}`),
  );
}
