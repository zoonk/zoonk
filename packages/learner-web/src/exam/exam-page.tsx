import { getMockOptions } from "@zoonk/core/exams/mocks/get-mock-options";
import { getExamView } from "@zoonk/core/exams/view/get-exam-view";
import { getPathPreparation } from "@zoonk/core/view-models/progress/get-progress-view";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { ExamOptionsMenu } from "@zoonk/learn/exam/exam-screen";
import { LearnPageBar } from "@zoonk/learn/shell/learn-bar";
import { toSyllabusSection } from "@zoonk/learn/syllabus/syllabus-section-view";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { DetailSkeleton } from "../components/learn/detail-skeleton";
import { StagesPageBar } from "../components/learn/stages-page-bar";
import { LearnNoGoal } from "../frame/learn-no-goal";
import { LearnNotFound } from "../frame/learn-not-found";
import { readNextStop } from "../lib/session/read-next-stop";
import { ExamScreenClient } from "./exam-screen-client";

export async function getExamMetadata(): Promise<Metadata> {
  const t = await getExtracted();
  return { title: t("Your exam") };
}

async function ExamContent() {
  const [result, mocks, preparation, next, syllabus] = await Promise.all([
    getExamView({}),
    getMockOptions(),
    getPathPreparation(),
    readNextStop(),
    getPathSyllabusView(),
  ]);

  if (result.status === "noGoal" || result.status === "unauthorized") {
    const t = await getExtracted();

    return (
      <LearnNoGoal
        bar={<StagesPageBar root title={t("Your exam")} />}
        description={t("Your exam’s areas, how ready you are for each, and its mock exams.")}
        next="/exam"
        title={t("Your exam")}
      />
    );
  }

  if (result.status !== "ready") {
    return <LearnNotFound />;
  }

  return (
    <ExamScreenClient
      exam={result.exam}
      mocks={mocks.status === "ready" ? mocks.view : null}
      preparation={
        preparation.status === "ready" && preparation.preparation
          ? { next, preparation: preparation.preparation }
          : null
      }
      syllabus={syllabus.status === "ready" ? toSyllabusSection(syllabus.syllabus) : null}
    />
  );
}

export function ExamPage() {
  return (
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
  );
}
