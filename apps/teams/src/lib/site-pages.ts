import { CoursesPage, getCoursesMetadata } from "@/components/pages/courses-page";
import { HomePage, getHomeMetadata } from "@/components/pages/home-page";
import { PracticePage, getPracticeMetadata } from "@/components/pages/practice-page";
import { PricingPage, getPricingMetadata } from "@/components/pages/pricing-page";
import { PrivacyPage, getPrivacyMetadata } from "@/components/pages/privacy-page";
import { RequiredPage, getRequiredMetadata } from "@/components/pages/required-page";
import { TermsPage, getTermsMetadata } from "@/components/pages/terms/terms-page";
import { YourAiPage, getYourAiMetadata } from "@/components/pages/your-ai-page";
import { type BillCurrency } from "@zoonk/company-prices/bill-currencies";
import { type Metadata } from "next";
import { type ComponentType } from "react";
import { type SitePath } from "./site-paths";

type SitePageParts = {
  Page: ComponentType<{ currency: BillCurrency }>;
  getMetadata: (currency: BillCurrency) => Promise<Metadata>;
};

/** Each page is built once at its own address, in dollars, and once in every other currency. */
export const SITE_PAGES: Record<SitePath, SitePageParts> = {
  "/": { Page: HomePage, getMetadata: getHomeMetadata },
  "/courses": { Page: CoursesPage, getMetadata: getCoursesMetadata },
  "/practice": { Page: PracticePage, getMetadata: getPracticeMetadata },
  "/pricing": { Page: PricingPage, getMetadata: getPricingMetadata },
  "/privacy": { Page: PrivacyPage, getMetadata: getPrivacyMetadata },
  "/required": { Page: RequiredPage, getMetadata: getRequiredMetadata },
  "/terms": { Page: TermsPage, getMetadata: getTermsMetadata },
  "/your-ai": { Page: YourAiPage, getMetadata: getYourAiMetadata },
};
