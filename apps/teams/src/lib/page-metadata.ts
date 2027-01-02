import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { getShareCard } from "@zoonk/utils/share-card";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { getAlternates } from "./alternates";
import { type LawPath } from "./laws";
import { shareCards } from "./pieces.json";
import { type SitePath } from "./site-paths";

export async function getPageMetadata({
  href,
  locales,
  ...page
}: Pick<Metadata, "description" | "title"> & {
  href: LawPath | SitePath;
  locales?: readonly SupportedLocale[];
}): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const alt = t({
    description: "Describes the picture a shared link to Zoonk for Teams shows.",
    message: "Train your team on anything.",
  });

  return {
    ...page,
    ...getShareCard({ alt, cards: shareCards, locale }),
    alternates: getAlternates({ href, locale, locales }),
  };
}
