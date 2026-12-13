import { NotFoundPage } from "@/components/errors/not-found-page";
import { DetailSkeleton } from "@/components/learn/detail-skeleton";
import { getTutorViewer } from "@/lib/learn/tutor-viewer";
import { hasChapterMindMaps } from "@zoonk/core/mind-maps/mind-map-contract";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { type Metadata } from "next";
import { getExtracted } from "next-intl/server";
import { Suspense } from "react";
import { LearnNotFound } from "../../_components/learn-not-found";
import { SubjectProvider } from "./subject-screen-client";

type Props = { children: React.ReactNode };

export const metadata: Metadata = { title: null };

/** One session shell for every subject link. Only the screen's choice depends on the URL. */
async function SubjectBody({ children }: Props) {
  const [result, tutor, t] = await Promise.all([
    getPathSyllabusView(),
    getTutorViewer(),
    getExtracted(),
  ]);

  if (result.status === "noGoal" || result.status === "unauthorized") {
    return children;
  }

  if (result.status !== "ready") {
    return (
      <NotFoundPage>
        <title>{`${t("Plan")} | Zoonk`}</title>
        <LearnNotFound />
      </NotFoundPage>
    );
  }

  return (
    <SubjectProvider
      goalId={result.syllabus.goal.id}
      hasMindMaps={hasChapterMindMaps(result.syllabus.goal.kind)}
      subjects={result.syllabus.subjects}
      missing={<LearnNotFound />}
      fallbackTitle={t("Plan")}
      syllabus={{
        examDocument: result.syllabus.examDocument,
        fromMaterial: result.syllabus.fromMaterial,
        goal: result.syllabus.goal,
        hasNotice: result.syllabus.hasNotice,
        questionsSource: result.syllabus.questionsSource,
        sharedExams: result.syllabus.sharedExams,
        writtenPractice: result.syllabus.writtenPractice,
      }}
      tutor={tutor}
    >
      {children}
    </SubjectProvider>
  );
}

export default function SubjectLayout(props: Props) {
  return (
    <Suspense fallback={<DetailSkeleton bottomBar />}>
      <SubjectBody {...props} />
    </Suspense>
  );
}
