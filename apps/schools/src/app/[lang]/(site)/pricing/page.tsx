import { PricingPage, getPricingMetadata } from "@/components/site/pricing-page";
import { DEFAULT_PRICE_PLACE } from "@/lib/price-place";

export const ensureStatic = "navigation";

export const generateMetadata = () => getPricingMetadata(DEFAULT_PRICE_PLACE);

/** The proxy serves visitors who pay other prices their own copy of it. */
export default function Pricing() {
  return <PricingPage place={DEFAULT_PRICE_PLACE} />;
}
