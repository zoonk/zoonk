import { hasChapterMindMaps } from "@zoonk/core/mind-maps/mind-map-contract";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { findSubjectPage } from "@zoonk/core/view-models/syllabus/written-subject-page";
import { getExtracted } from "next-intl/server";
import { SiteTitle } from "../components/learn/site-title";
import { LearnNotFound } from "../frame/learn-not-found";
import { getTutorViewer } from "../lib/learn/tutor-viewer";
import { SubjectProvider } from "./subject-screen-client";

type Props = { children: React.ReactNode; subjectKey?: string };

export async function SubjectData({ children, subjectKey }: Props) {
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
      <>
        <SiteTitle>{t("Plan")}</SiteTitle>
        <LearnNotFound />
      </>
    );
  }

  const chosen =
    subjectKey === undefined ? null : findSubjectPage({ ...result.syllabus, name: subjectKey });

  return (
    <SubjectProvider
      goalId={result.syllabus.goal.id}
      hasMindMaps={hasChapterMindMaps(result.syllabus.goal.kind)}
      subjects={
        subjectKey === undefined
          ? result.syllabus.subjects
          : result.syllabus.subjects.filter((subject) => subject === chosen)
      }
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
