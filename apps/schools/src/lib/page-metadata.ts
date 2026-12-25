import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getShareCard } from "@zoonk/utils/share-card";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { type SitePath, getAlternates } from "./alternates";
import manifest from "./pieces.json";

/** A page's metadata with its address in every language and the site's share card. */
export async function getPageMetadata({
  href,
  ...page
}: Pick<Metadata, "description" | "title"> & { href: SitePath }): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const alt = t({
    description: "Describes the picture a shared link to the schools' site shows.",
    message: "Teach every class. Know every student.",
  });

  return {
    ...page,
    alternates: getAlternates({ href, locale }),
    ...getShareCard({ alt, cards: manifest.shareCards, locale }),
  };
}
