import { NEW_SCHOOL_PATH } from "@/lib/new-school-path";
import { getPrices } from "@zoonk/core/schools/billing/get-prices";
import { findPrices } from "@zoonk/core/schools/billing/prices";
import { getAppLocale } from "@zoonk/learner-web/i18n/locale";
import { getPathname } from "@zoonk/learner-web/i18n/navigation";
import { em } from "@zoonk/ui/components/poster-field";
import { SitePricesField } from "@zoonk/ui/components/site-prices";
import { getExtracted } from "next-intl/server";
import { PriceBoard } from "./price-board";

/** `first` is the prices page's own first screen. */
export async function Prices({ currency, first = false }: { currency: string; first?: boolean }) {
  const [t, locale, prices] = await Promise.all([getExtracted(), getAppLocale(), getPrices()]);

  return (
    <SitePricesField
      first={first}
      headline={t.rich({
        description:
          "Over the schools' prices: each student has one price, and there is no other charge. <em> marks the part on its own line.",
        message: "Pay per student. <em>Nothing else.</em>",
        values: { em },
      })}
    >
      <PriceBoard
        href={getPathname({ href: NEW_SCHOOL_PATH, locale })}
        prices={findPrices(prices, currency)}
      />
    </SitePricesField>
  );
}
