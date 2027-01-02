import { PricingPage, getPricingMetadata } from "@/components/site/pricing-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getPricingMetadata(DEFAULT_CURRENCY);

/** The proxy serves visitors who pay other prices their own copy of it. */
export default function Pricing() {
  return <PricingPage currency={DEFAULT_CURRENCY} />;
}
