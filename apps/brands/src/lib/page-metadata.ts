import { getAppLocale } from "@/i18n/locale";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { getAlternates } from "./alternates";
import manifest from "./pieces.json";

const SHARE_CARDS: Readonly<Record<string, string>> = manifest.shareCards;

export async function getPageMetadata({
  href,
  ...page
}: Pick<Metadata, "description" | "title"> & {
  href: Parameters<typeof getAlternates>[0]["href"];
}): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const card = {
    alt: t({
      description: "Describes the picture a shared link to the companies' site shows.",
      message: "Two short lessons on phones, each showing a product with a ring on what to press.",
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
