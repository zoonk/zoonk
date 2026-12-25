import { DEFAULT_LOCALE } from "./locale";

/** The size every app that unfurls a link draws whole. */
export const SHARE_CARD_SIZE = { height: 630, width: 1200 };

/** The picture a shared link shows, for a page's metadata. English until the visitor's language has one in `cards`. */
export function getShareCard({
  alt,
  cards,
  locale,
}: {
  alt: string;
  cards: Readonly<Record<string, string>>;
  locale: string;
}) {
  const url = cards[locale] ?? cards[DEFAULT_LOCALE] ?? "";

  return {
    openGraph: { images: [{ ...SHARE_CARD_SIZE, alt, url }] },
    twitter: { card: "summary_large_image" as const },
  };
}
