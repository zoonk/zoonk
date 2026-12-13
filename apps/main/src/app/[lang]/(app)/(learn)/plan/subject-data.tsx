import { NotFoundPage } from "@/components/errors/not-found-page";
import { getTutorViewer } from "@/lib/learn/tutor-viewer";
import { hasChapterMindMaps } from "@zoonk/core/mind-maps/mind-map-contract";
import { getPathSyllabusView } from "@zoonk/core/view-models/syllabus/get-syllabus-view";
import { getExtracted } from "next-intl/server";
import { LearnNotFound } from "../_components/learn-not-found";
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
      subjects={
        subjectKey === undefined
          ? result.syllabus.subjects
          : result.syllabus.subjects.filter((subject) => subject.key === subjectKey)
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
