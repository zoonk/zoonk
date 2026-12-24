import { getFirstPlace } from "@/lib/first-price-place";
import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { PRICES, PRICE_PLACES, type PricePlace } from "@zoonk/core/schools/billing/prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { Field, Headline, em } from "@zoonk/ui/components/poster-field";
import { getExtracted } from "next-intl/server";
import { PriceBoard } from "./price-board";

/** Written on the server, since a browser may name a country another way. */
async function getPlaces(): Promise<{ name: string; place: PricePlace }[]> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);
  const regions = new Intl.DisplayNames([locale], { type: "region" });

  return PRICE_PLACES.map((place) => {
    const prices = PRICES[place];
    const country = prices.country && regions.of(prices.country);

    if (!country) {
      return { name: t("Another country"), place };
    }

    if (!("kind" in prices)) {
      return { name: country, place };
    }

    const name =
      prices.kind === "public"
        ? t("{country}, public schools", { country })
        : t("{country}, private schools", { country });

    return { name, place };
  });
}

/** `first` is the prices page's own first screen. */
export async function Prices({ first = false }: { first?: boolean }) {
  const [t, locale, places] = await Promise.all([getExtracted(), getAppLocale(), getPlaces()]);

  return (
    <Field first={first} tone="peach">
      <div className="st-wrap st-room">
        <Headline
          as={first ? "h1" : "h2"}
          className="text-center"
          size={first ? "wide" : "section"}
        >
          {t.rich({
            description:
              "Over the schools' prices: each student has one price, and there is no other charge. <em> marks the part on its own line.",
            message: "Pay per student. <em>Nothing else.</em>",
            values: { em },
          })}
        </Headline>
        <PriceBoard
          first={getFirstPlace(locale)}
          href={getPathname({ href: NEW_SCHOOL_PATH, locale })}
          places={places}
        />
      </div>
    </Field>
  );
}
