/** What a page's metadata says to show for a link to it: the site's card in `locale`, or in English. */
export function getShareCard({
  alt,
  cards,
  locale,
}: {
  alt: string;
  /** Each language's picture, as `marketing:site-stills` wrote them in the site's `pieces.json`. */
  cards: Readonly<Record<string, string>>;
  locale: string;
}) {
  return {
    openGraph: {
      images: [{ alt, height: 630, url: cards[locale] ?? cards.en ?? "", width: 1200 }],
    },
    twitter: { card: "summary_large_image" as const },
  };
}
