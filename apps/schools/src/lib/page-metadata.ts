import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { type SitePath, getAlternates } from "./alternates";
import manifest from "./pieces.json";

const SHARE_CARDS: Readonly<Record<string, string>> = manifest.shareCards;

/** A page's metadata with its address in every language and the site's share card. */
export async function getPageMetadata({
  href,
  ...page
}: Pick<Metadata, "description" | "title"> & { href: SitePath }): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const card = {
    alt: t({
      description: "Describes the picture a shared link to the schools' site shows.",
      message: "Teach every class. Know every student.",
    }),
    height: 630,
    url: SHARE_CARDS[locale] ?? SHARE_CARDS.en ?? "",
    width: 1200,
  };

  return {
    ...page,
    alternates: getAlternates({ href, locale }),
    openGraph: { images: [card] },
    twitter: { card: "summary_large_image" },
  };
}
