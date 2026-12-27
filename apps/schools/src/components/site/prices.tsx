import { getFirstPlace } from "@/lib/first-price-place";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { PRICES, PRICE_PLACES, type PricePlace } from "@zoonk/core/schools/billing/prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { em } from "@zoonk/ui/components/poster-field";
import { SitePrices } from "@zoonk/ui/components/site-prices";
import { getExtracted } from "next-intl/server";
import { PriceBoard } from "./price-board";

/** Written on the server, since a browser may name a country another way. */
async function getPlaces(): Promise<{ name: string; place: PricePlace }[]> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const regions = new Intl.DisplayNames([locale], { type: "region" });

  return PRICE_PLACES.map((place) => {
    const { country } = PRICES[place];
    return { name: (country && regions.of(country)) ?? t("Another country"), place };
  });
}

/** `first` is the prices page's own first screen. */
export async function Prices({ first = false }: { first?: boolean }) {
  const [t, locale, places] = await Promise.all([getExtracted(), getAppLocale(), getPlaces()]);

  return (
    <SitePrices
      first={first}
      title={t.rich({
        description:
          "Over the schools' prices: each student has one price, and there is no other charge. <em> marks the part on its own line.",
        message: "Pay per student. <em>Nothing else.</em>",
        values: { em },
      })}
    >
      <PriceBoard
        first={getFirstPlace(locale)}
        href={getPathname({ href: NEW_SCHOOL_PATH, locale })}
        places={places}
      />
    </SitePrices>
  );
}
