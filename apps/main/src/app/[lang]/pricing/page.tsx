import { PricingPage, getPricingPageMetadata } from "@/components/pricing/pricing-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getPricingPageMetadata();

/** The pricing page in the default currency; `page-routes.ts` serves other countries their variant. */
export default function Pricing() {
  return <PricingPage currency={DEFAULT_CURRENCY} />;
}
