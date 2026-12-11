import { PricingPage, getPricingPageMetadata } from "@/components/pricing/pricing-page";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";

export const generateMetadata = () => getPricingPageMetadata();

export default function PricingInCurrency() {
  return (
    <>
      <PageStyles file="[lang]/pricing/isk/page.tsx" />
      <PricingPage currency="isk" />
    </>
  );
}
