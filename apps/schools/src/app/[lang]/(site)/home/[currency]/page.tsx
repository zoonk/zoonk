import { HomePage, getHomeMetadata } from "@/components/site/home-page";
import { NotFoundPage } from "@/components/site/not-found-page";
import { findPricedCurrency, listPricedCurrencies } from "@/lib/price-currency";
import {
  NotFoundPage as NotFoundAnswer,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/home/[currency]">;

// copied-on-purpose: Next reads how a route is kept from the route's own file, so prices repeat home.
export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return listPricedCurrencies().map((currency) => ({ currency }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const currency = findPricedCurrency((await params).currency);
  return currency ? getHomeMetadata() : getNotFoundMetadata();
}

/** What the proxy serves at `/` to a visitor who pays in this currency. */
export default async function HomeInCurrency({ params }: Props) {
  const currency = findPricedCurrency((await params).currency);

  return currency ? (
    <HomePage currency={currency} />
  ) : (
    <NotFoundAnswer>
      <NotFoundPage />
    </NotFoundAnswer>
  );
}
