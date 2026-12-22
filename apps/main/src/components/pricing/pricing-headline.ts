import { keepEm, splitMarkedTitle } from "@/lib/metadata/share-card-title";
import { getExtracted } from "next-intl/server";

/** Pricing's headline in its two halves, for the page and its share card. */
export async function getPricingHeadline(locale: string) {
  const t = await getExtracted({ locale, namespace: "marketing" });

  return splitMarkedTitle(
    t.markup({
      description:
        "The Pricing page's headline, in two sentences. “Plus” is the name of the subscription. <em> marks the second, on its own line.",
      message: "Start free. <em>Keep going with Plus.</em>",
      values: { em: keepEm },
    }),
  );
}
