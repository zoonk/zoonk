import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { type SolutionSlug, getMarketingHref } from "@/lib/public/marketing-pages";
import { type Metadata } from "next";
import { lang } from "next/root-params";
import { getMarketingHeroes } from "./marketing-heroes";
import { type MarketingPageContent } from "./marketing-page";
import { getCareerChangePage } from "./pages/career-change";
import { getExamPrepPage } from "./pages/exam-prep";
import { getGrowYourBusinessPage } from "./pages/grow-your-business";
import { getLanguageLearningPage } from "./pages/language-learning";
import { getLearnAnythingPage } from "./pages/learn-anything";
import { getSchoolAndCollegePage } from "./pages/school-and-college";

export const MARKETING_CONTENT: Readonly<
  Record<SolutionSlug, () => Promise<MarketingPageContent>>
> = {
  "career-change": getCareerChangePage,
  "exam-prep": getExamPrepPage,
  "grow-your-business": getGrowYourBusinessPage,
  "language-learning": getLanguageLearningPage,
  "learn-anything": getLearnAnythingPage,
  "school-and-college": getSchoolAndCollegePage,
};

export async function getMarketingPageMetadata(slug: SolutionSlug): Promise<Metadata> {
  const language = await lang();

  const [{ description, title }, heroes] = await Promise.all([
    MARKETING_CONTENT[slug](),
    getMarketingHeroes(language),
  ]);

  const href = getMarketingHref(slug);

  return {
    alternates: getLocalizedAlternates({ href, language }),
    description,
    openGraph: getPageShareCardImage({ alt: heroes[slug].promise, href, locale: language }),
    title: { absolute: title },
  };
}
