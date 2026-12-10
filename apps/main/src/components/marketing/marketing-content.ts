import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { type MarketingSlug, getMarketingHref } from "@/lib/public/marketing-pages";
import { type Metadata } from "next";
import { lang } from "next/root-params";
import { getMarketingHeroes } from "./marketing-heroes";
import { type MarketingPageContent } from "./marketing-page";
import { getCareerChangePage } from "./pages/career-change";
import { getCertificatesPage } from "./pages/certificates";
import { getChallengesPage } from "./pages/challenges";
import { getConversationPracticePage } from "./pages/conversation-practice";
import { getExamPrepPage } from "./pages/exam-prep";
import { getGrowYourBusinessPage } from "./pages/grow-your-business";
import { getLanguageLearningPage } from "./pages/language-learning";
import { getLearnAnythingPage } from "./pages/learn-anything";
import { getMindMapsPage } from "./pages/mind-maps";
import { getMistakeReviewPage } from "./pages/mistake-review";
import { getMockExamsPage } from "./pages/mock-exams";
import { getPersonalTutorPage } from "./pages/personal-tutor";
import { getSchoolAndCollegePage } from "./pages/school-and-college";
import { getShortLessonsPage } from "./pages/short-lessons";
import { getSkipWhatYouKnowPage } from "./pages/skip-what-you-know";
import { getSpacedReviewPage } from "./pages/spaced-review";
import { getStudyPlanPage } from "./pages/study-plan";
import { getStudyRemindersPage } from "./pages/study-reminders";
import { getWritingFeedbackPage } from "./pages/writing-feedback";
import { getYourOwnMaterialPage } from "./pages/your-own-material";

export const MARKETING_CONTENT: Readonly<
  Record<MarketingSlug, () => Promise<MarketingPageContent>>
> = {
  "career-change": getCareerChangePage,
  certificates: getCertificatesPage,
  challenges: getChallengesPage,
  "conversation-practice": getConversationPracticePage,
  "exam-prep": getExamPrepPage,
  "grow-your-business": getGrowYourBusinessPage,
  "language-learning": getLanguageLearningPage,
  "learn-anything": getLearnAnythingPage,
  "mind-maps": getMindMapsPage,
  "mistake-review": getMistakeReviewPage,
  "mock-exams": getMockExamsPage,
  "personal-tutor": getPersonalTutorPage,
  "school-and-college": getSchoolAndCollegePage,
  "short-lessons": getShortLessonsPage,
  "skip-what-you-know": getSkipWhatYouKnowPage,
  "spaced-review": getSpacedReviewPage,
  "study-plan": getStudyPlanPage,
  "study-reminders": getStudyRemindersPage,
  "writing-feedback": getWritingFeedbackPage,
  "your-own-material": getYourOwnMaterialPage,
};

export async function getMarketingPageMetadata(slug: MarketingSlug): Promise<Metadata> {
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
