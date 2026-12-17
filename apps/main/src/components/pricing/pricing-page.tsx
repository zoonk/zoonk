import { IndexHero, em } from "@/components/marketing/index-hero";
import { line } from "@/components/marketing/solution-page";
import { PricingQuestions, getPlusPricingMetadata } from "@/components/pricing/plus-pricing";
import { getPricingName } from "@/components/pricing/pricing-words";
import { PublicPage } from "@/components/public/public-page";
import { SiteClosing } from "@/components/public/site-closing";
import { getPlusPrices } from "@/data/subscriptions/get-plus-prices";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { BILLING_CURRENCIES, DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { StudioMonth } from "./studio-month";
import { StudioPlans } from "./studio-plans";
import "@/components/public/public-site.css";
import "@/components/public/public-site-solutions.css";

/** Every currency variant of the pricing page is the pricing page: one address, `/pricing`. */
export async function getPricingPageMetadata(): Promise<Metadata> {
  const language = await lang();

  const [metadata, name] = await Promise.all([getPlusPricingMetadata(), getPricingName(language)]);

  return {
    ...metadata,
    alternates: getLocalizedAlternates({ href: "/pricing", language }),
    openGraph: getPageShareCardImage({ alt: name, href: "/pricing", locale: language }),
  };
}

function readCurrency(currency: string): string {
  return BILLING_CURRENCIES.includes(currency) ? currency : DEFAULT_CURRENCY;
}

/**
 * Static: its HTML is a visitor's, and the browser's learner summary shows another reader theirs.
 * Each currency is a static route that the proxy serves (`static-value-routes.test.ts`).
 */
export async function PricingPage({ currency }: { currency: string }) {
  const [t, name, goals, { monthlyPrice, yearlyPrice }] = await Promise.all([
    getExtracted("marketing"),
    getPricingName(),
    getExampleGoals(),
    getPlusPrices(readCurrency(currency)),
  ]);

  const example = goals["career-change"];

  return (
    <PublicPage
      closing={<SiteClosing example={example} />}
      ownStart
      pathname="/pricing"
      rootClassName="st-pricing"
    >
      <IndexHero
        example={example}
        name={name}
        title={t.rich({
          description:
            "The Pricing page's headline. “Plus” is the name of the subscription. <line> marks each sentence, which starts its own line. <em> marks the highlighted word, drawn in the accent color.",
          message: "<line>Start free.</line> <line>Keep going with <em>Plus.</em></line>",
          values: { em, line },
        })}
      >
        <StudioPlans monthlyPrice={monthlyPrice} yearlyPrice={yearlyPrice} />
      </IndexHero>

      <StudioMonth />
      <PricingQuestions />
    </PublicPage>
  );
}
