import { getProfileQuestions } from "@zoonk/core/profile/questions/get-profile-questions";
import {
  PROFILE_QUESTIONS,
  isBiographyQuestion,
  isProfileQuestion,
} from "@zoonk/core/profile/questions/profile-question-rules";
import { Page } from "@zoonk/learn/_components/page";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { NotFoundPage } from "../components/errors/not-found-page";
import { PageNotFound } from "../components/learn/page-not-found";
import { getAppLocale } from "../i18n/locale";
import { type RouteProps } from "../i18n/route-props";
import { AboutYouQuestion } from "./about-you-question";
import { ProtectedSection } from "./protected-section";
import { QuestionFallback } from "./question-fallback";

type Props = RouteProps<"question">;

/** The questions are a closed set, so their pages prerender with the Settings frame. */
export function generateStaticParams() {
  return PROFILE_QUESTIONS.map((question) => ({ question }));
}

export async function getAboutYouQuestionMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { robots: { follow: false, index: false }, title: t("About you") };
}

async function QuestionContent({ params }: Props) {
  const { question: id } = await params;

  if (!isProfileQuestion(id)) {
    return (
      <NotFoundPage>
        <PageNotFound />
      </NotFoundPage>
    );
  }

  const view = await getProfileQuestions({ locale: await getAppLocale() });
  const question = view?.questions.find((item) => item.id === id);
  // With memory off, only how they learn can change: the rest would write memory.
  if (view && (!question || (!view.memoryEnabled && isBiographyQuestion(id)))) {
    return <PageNotFound />;
  }

  return (
    <Page>
      <ProtectedSection allowGuests next={`/settings/about-you/${id}`}>
        {view && question && (
          <AboutYouQuestion key={id} memoryEnabled={view.memoryEnabled} question={question} />
        )}
      </ProtectedSection>
    </Page>
  );
}

export function AboutYouQuestionPage(props: Props) {
  return (
    <Suspense
      fallback={
        <Page>
          <QuestionFallback />
        </Page>
      }
    >
      <QuestionContent {...props} />
    </Suspense>
  );
}
