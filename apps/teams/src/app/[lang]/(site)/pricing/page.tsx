import { PricingPage, getPricingMetadata } from "@/components/pages/pricing-page";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const ensureStatic = "navigation";

export const generateMetadata = () => getPricingMetadata(DEFAULT_CURRENCY);

export default function Page() {
  return <PricingPage currency={DEFAULT_CURRENCY} />;
}
