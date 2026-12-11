import { PricingPage, getPricingPageMetadata } from "@/components/pricing/pricing-page";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { DEFAULT_CURRENCY } from "@zoonk/utils/currency";

export const generateMetadata = () => getPricingPageMetadata();

/** The pricing page in the default currency; the proxy serves other countries their variant. */
export default function Pricing() {
  return (
    <>
      <PageStyles file="[lang]/pricing/page.tsx" />
      <PricingPage currency={DEFAULT_CURRENCY} />
    </>
  );
}
