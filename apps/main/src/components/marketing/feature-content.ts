import { getLocalizedAlternates } from "@/lib/metadata/localized-url";
import { getPageShareCardImage } from "@/lib/metadata/share-card-image";
import { type FeatureSlug, getFeatureHref } from "@/lib/public/marketing-pages";
import { type Metadata } from "next";
import { lang } from "next/root-params";
import { type FeaturePageContent } from "./feature-page";
import { getMarketingHeroes } from "./marketing-heroes";
import { getCertificatesPage } from "./pages/certificates";
import { getConversationPracticePage } from "./pages/conversation-practice";
import { getHandsOnPracticePage } from "./pages/hands-on-practice";
import { getMindMapsPage } from "./pages/mind-maps";
import { getMistakeReviewPage } from "./pages/mistake-review";
import { getMockExamsPage } from "./pages/mock-exams";
import { getPersonalPagePage } from "./pages/personal-page";
import { getPersonalTutorPage } from "./pages/personal-tutor";
import { getShortLessonsPage } from "./pages/short-lessons";
import { getSkipWhatYouKnowPage } from "./pages/skip-what-you-know";
import { getSpacedReviewPage } from "./pages/spaced-review";
import { getStudyPlanPage } from "./pages/study-plan";
import { getStudyRemindersPage } from "./pages/study-reminders";
import { getTricksterPage } from "./pages/trickster";
import { getWritingFeedbackPage } from "./pages/writing-feedback";
import { getYourOwnMaterialPage } from "./pages/your-own-material";

export const FEATURE_CONTENT: Readonly<Record<FeatureSlug, () => Promise<FeaturePageContent>>> = {
  certificates: getCertificatesPage,
  "conversation-practice": getConversationPracticePage,
  "hands-on-practice": getHandsOnPracticePage,
  "mind-maps": getMindMapsPage,
  "mistake-review": getMistakeReviewPage,
  "mock-exams": getMockExamsPage,
  "personal-page": getPersonalPagePage,
  "personal-tutor": getPersonalTutorPage,
  "short-lessons": getShortLessonsPage,
  "skip-what-you-know": getSkipWhatYouKnowPage,
  "spaced-review": getSpacedReviewPage,
  "study-plan": getStudyPlanPage,
  "study-reminders": getStudyRemindersPage,
  trickster: getTricksterPage,
  "writing-feedback": getWritingFeedbackPage,
  "your-own-material": getYourOwnMaterialPage,
};

export async function getFeaturePageMetadata(slug: FeatureSlug): Promise<Metadata> {
  const language = await lang();

  const [{ description, title }, heroes] = await Promise.all([
    FEATURE_CONTENT[slug](),
    getMarketingHeroes(language),
  ]);

  const href = getFeatureHref(slug);

  return {
    alternates: getLocalizedAlternates({ href, language }),
    description,
    openGraph: getPageShareCardImage({ alt: heroes[slug], href, locale: language }),
    title: { absolute: title },
  };
}
