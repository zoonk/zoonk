import { getAppLocale } from "@/i18n/locale";
import { getShareCard } from "@zoonk/utils/share-card";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { getAlternates } from "./alternates";
import manifest from "./pieces.json";

export async function getPageMetadata({
  href,
  ...page
}: Pick<Metadata, "description" | "title"> & {
  href: Parameters<typeof getAlternates>[0]["href"];
}): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  const alt = t({
    description: "Describes the picture a shared link to the companies' site shows.",
    message: "Type your website. Get your academy.",
  });

  return {
    ...page,
    alternates: getAlternates({ href, locale }),
    ...getShareCard({ alt, cards: manifest.shareCards, locale }),
  };
}
