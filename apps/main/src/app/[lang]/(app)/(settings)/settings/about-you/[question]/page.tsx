import { NotFoundPage } from "@/components/errors/not-found-page";
import { PageNotFound } from "@/components/public/not-found-message";
import { getAppLocale } from "@/i18n/locale";
import { redirect } from "@/i18n/navigation";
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
    return (
      <NotFoundPage>
        <PageNotFound />
      </NotFoundPage>
    );
  }

  const locale = await getAppLocale();
  const view = await getProfileQuestions({ locale });
  const question = view?.questions.find((item) => item.id === id);
  // Off, memory can't take the answer: the list says so and turns it on.
  if (view && !view.memoryEnabled && isBiographyQuestion(id)) {
    redirect({ href: "/settings/about-you", locale });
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

export default function AboutYouQuestionPage(props: Props) {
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
