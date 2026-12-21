import { RelatedPosters } from "@/components/marketing/feature-posters";
import { Field, em } from "@/components/marketing/poster-field";
import { CenterHero } from "@/components/marketing/poster-hero";
import { PricingQuestions, getPlusPricingMetadata } from "@/components/pricing/plus-pricing";
import { getPricingName } from "@/components/pricing/pricing-words";
import { PublicPage } from "@/components/public/public-page";
import { SiteClosing } from "@/components/public/site-closing";
import { getPlusPrices } from "@/data/subscriptions/get-plus-prices";
import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { getExampleGoals } from "@/lib/public/examples/example-goals";
import { type FeatureSlug } from "@/lib/public/marketing-pages";
import { BILLING_CURRENCIES, DEFAULT_CURRENCY } from "@zoonk/utils/currency";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { lang } from "next/root-params";
import { StudioMonth } from "./studio-month";
import { StudioPlans } from "./studio-plans";
import "@/components/public/public-site.css";
import "@/components/public/public-pricing.css";

/** What Plus adds, as the posters of the features it opens up. */
const PLUS_FEATURES = [
  "mock-exams",
  "study-plan",
  "personal-tutor",
  "conversation-practice",
  "certificates",
] as const satisfies readonly FeatureSlug[];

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
  const [t, goals, { monthlyPrice, yearlyPrice }] = await Promise.all([
    getExtracted("marketing"),
    getExampleGoals(),
    getPlusPrices(readCurrency(currency)),
  ]);

  return (
    <PublicPage
      closing={<SiteClosing example={goals["career-change"]} />}
      ownStart
      pathname="/pricing"
      rootClassName="st-pricing"
      tone="blue"
    >
      <CenterHero
        size="hero"
        title={t.rich({
          description:
            "The Pricing page's headline, in two sentences. “Plus” is the name of the subscription. <em> marks the second, on its own line.",
          message: "Start free. <em>Keep going with Plus.</em>",
          values: { em },
        })}
        tone="blue"
      >
        <div className="st-plans-room" />
      </CenterHero>

      <Field className="st-plans-field" tone="paper">
        <StudioPlans monthlyPrice={monthlyPrice} yearlyPrice={yearlyPrice} />
        <StudioMonth />
      </Field>

      <RelatedPosters
        slugs={PLUS_FEATURES}
        title={t({
          description: "On the Pricing page, over cards of what the Plus subscription includes.",
          message: "With Plus",
        })}
      />
      <PricingQuestions />
    </PublicPage>
  );
}
