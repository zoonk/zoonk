import { getAppLocale } from "@/i18n/locale";
import { getProfileQuestions } from "@zoonk/core/profile/questions/get-profile-questions";
import {
  PROFILE_QUESTIONS,
  isBiographyQuestion,
  isProfileQuestion,
} from "@zoonk/core/profile/questions/profile-question-contract";
import { Page } from "@zoonk/learn/_components/page";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProtectedSection } from "../../../_components/protected-section";
import { AboutYouQuestion } from "./about-you-question";
import { QuestionFallback } from "./question-fallback";

type Props = PageProps<"/[lang]/settings/about-you/[question]">;

/** The questions are a closed set, so their pages prerender with the Settings frame. */
export function generateStaticParams() {
  return PROFILE_QUESTIONS.map((question) => ({ question }));
}

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("About you") };
}

async function QuestionContent({ params }: Props) {
  const { question: id } = await params;

  if (!isProfileQuestion(id)) {
    notFound();
  }

  const view = await getProfileQuestions({ locale: await getAppLocale() });
  const question = view?.questions.find((item) => item.id === id);
  // With memory off, only how they learn can change: the rest would write memory.
  if (view && (!question || (!view.memoryEnabled && isBiographyQuestion(id)))) {
    notFound();
  }

  return (
    <ProtectedSection allowGuests next={`/settings/about-you/${id}`}>
      {view && question && (
        <AboutYouQuestion key={id} memoryEnabled={view.memoryEnabled} question={question} />
      )}
    </ProtectedSection>
  );
}

export default function AboutYouQuestionPage(props: Props) {
  return (
    <>
      <PageStyles file="[lang]/(app)/(settings)/settings/about-you/[question]/page.tsx" />
      <Page>
        <Suspense fallback={<QuestionFallback />}>
          <QuestionContent {...props} />
        </Suspense>
      </Page>
    </>
  );
}
