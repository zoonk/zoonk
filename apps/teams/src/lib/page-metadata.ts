import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { getAlternates } from "./alternates";
import { type LawPath } from "./laws";
import manifest from "./pieces.json";
import { type SitePath } from "./site-paths";

const SHARE_CARDS: Readonly<Record<string, string>> = manifest.shareCards;

/** A page's metadata with its address in every language and the site's share card. */
export async function getPageMetadata({
  href,
  locales,
  ...page
}: Pick<Metadata, "description" | "title"> & {
  href: LawPath | SitePath;
  /** The languages it exists in, when it isn't all of them. */
  locales?: readonly SupportedLocale[];
}): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const card = {
    alt: t({
      description: "Describes the picture a shared link to Zoonk for Teams shows.",
      message: "Train your team on anything.",
    }),
    height: 630,
    url: SHARE_CARDS[locale] ?? SHARE_CARDS.en ?? "",
    width: 1200,
  };

  return {
    ...page,
    alternates: getAlternates({ href, locale, locales }),
    openGraph: { images: [card] },
    twitter: { card: "summary_large_image" },
  };
}
