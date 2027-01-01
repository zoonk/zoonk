import { PricingPage, getPricingPageMetadata } from "@/components/pricing/pricing-page";
import { PublicNotFound } from "@/components/public/public-not-found";
import {
  NotFoundPage,
  getNotFoundMetadata,
} from "@zoonk/learner-web/components/errors/not-found-page";
import { BILLING_CURRENCIES, DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { type Metadata } from "next";

type Props = PageProps<"/[lang]/pricing/[currency]">;

const CURRENCIES = BILLING_CURRENCIES.filter((currency) => currency !== DEFAULT_CURRENCY);

export const ensureStatic = "navigation";

export const instant = { unstable_disableValidation: true };

export function generateStaticParams() {
  return CURRENCIES.map((currency) => ({ currency }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { currency } = await params;
  return CURRENCIES.includes(currency) ? getPricingPageMetadata() : getNotFoundMetadata();
}

/** What `page-routes.ts` serves at `/pricing` to a visitor billed in another currency than the default. */
export default async function PricingInCurrency({ params }: Props) {
  const { currency } = await params;

  if (!CURRENCIES.includes(currency)) {
    return (
      <NotFoundPage>
        <PublicNotFound />
      </NotFoundPage>
    );
  }

  return <PricingPage currency={currency} />;
}
