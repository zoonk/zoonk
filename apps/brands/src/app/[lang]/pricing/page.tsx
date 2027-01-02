import { PriceQuestions } from "@/components/price-questions";
import { Prices } from "@/components/prices";
import { SitePage } from "@/components/site-page";
import { getAppLocale } from "@/i18n/locale";
import { getPageMetadata } from "@/lib/page-metadata";
import { BRAND_PRICES } from "@zoonk/company-prices/brand-amounts";
import { DEFAULT_CURRENCY, formatPrice } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale] = await Promise.all([getExtracted(), getAppLocale()]);

  return getPageMetadata({
    description: t({
      description: "The companies' prices page in search results.",
      message:
        "Your page and its lessons cost {month} a month, plus {lesson} the first time someone who shares their progress with you completes one. AI costs only when you press for it.",
      values: {
        lesson: formatPrice(BRAND_PRICES.finishedLesson, DEFAULT_CURRENCY, locale),
        month: formatPrice(BRAND_PRICES.month, DEFAULT_CURRENCY, locale),
      },
    }),
    href: "/pricing",
    title: t("Pricing"),
  });
}

export default function PricingPage() {
  return (
    <SitePage current="pricing" tone="peach">
      <Prices first />
      <PriceQuestions />
    </SitePage>
  );
}
