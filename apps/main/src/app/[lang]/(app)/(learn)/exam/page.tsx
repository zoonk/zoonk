import { NotFoundPage } from "@/components/errors/not-found-page";
import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { JourneyPageBar } from "@/components/learn/journey-page-bar";
import { getMockOptions } from "@zoonk/core/exams/mocks/get-mock-options";
import { getExamView } from "@zoonk/core/exams/view/get-exam-view";
import { ExamOptionsMenu } from "@zoonk/learn/exam/exam-screen";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { PageStyles } from "@zoonk/ui/page-styles/page-styles-root";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNoGoal } from "../_components/learn-no-goal";
import { LearnNotFound } from "../_components/learn-not-found";
import { ExamScreenClient } from "./exam-screen-client";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your exam") };
}

async function ExamContent() {
  const [result, mocks] = await Promise.all([getExamView({}), getMockOptions()]);

  if (result.status === "noGoal" || result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <LearnNoGoal
        bar={<JourneyPageBar root title={t("Your exam")} />}
        description={t("Your exam's areas, how ready you are for each, and its mock exams.")}
        next="/exam"
        title={t("Your exam")}
      />
    );
  }

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  return (
    <ExamScreenClient exam={result.exam} mocks={mocks.status === "ready" ? mocks.view : null} />
  );
}

export default function ExamPage() {
  return (
    <>
      <PageStyles file="[lang]/(app)/(learn)/exam/page.tsx" />
      <Suspense
        fallback={
          <DetailSkeleton
            bar={
              <LearnPageBar back={{ href: "/plan" }} listed="learner">
                <ExamOptionsMenu />
              </LearnPageBar>
            }
            bottomBar
          />
        }
      >
        <ExamContent />
      </Suspense>
    </>
  );
}
