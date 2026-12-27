import { NotFoundPage } from "@/components/site/not-found-page";
import { PricingPage, getPricingMetadata } from "@/components/site/pricing-page";
import { findPricedCurrency, listPricedCurrencies } from "@/lib/price-currency";
import {
  NotFoundPage as NotFoundAnswer,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/pricing/[currency]">;

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return listPricedCurrencies().map((currency) => ({ currency }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const currency = findPricedCurrency((await params).currency);
  return currency ? getPricingMetadata(currency) : getNotFoundMetadata();
}

/** What the proxy serves at `/pricing` to a visitor who pays in this currency. */
export default async function PricingInCurrency({ params }: Props) {
  const currency = findPricedCurrency((await params).currency);

  return currency ? (
    <PricingPage currency={currency} />
  ) : (
    <NotFoundAnswer>
      <NotFoundPage />
    </NotFoundAnswer>
  );
}
