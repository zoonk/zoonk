"use client";

import { type PathLearnerOperation } from "@zoonk/core/plans/path-plan-contract";
import { findSubjectPage } from "@zoonk/core/view-models/syllabus/written-subject-page";
import { buildSubjectMindMapsHref } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { useHearMissions } from "@zoonk/learn/missions/mission-done-context";
import { namesModules } from "@zoonk/learn/syllabus/names-modules";
import { SubjectScreen, type SubjectSyllabus } from "@zoonk/learn/syllabus/subject-screen";
import { TopicOutlineProvider } from "@zoonk/learn/topic-outline/topic-outline-actions";
import { AskTutorEntry } from "@zoonk/player/questions/ask-tutor";
import { useExtracted } from "next-intl";
import { useParams, useSearchParams } from "next/navigation";
import { createContext, use, useMemo } from "react";
import { LearnerTutorScope, type TutorViewer } from "../components/learn/learner-ask-tutor";
import { useLearnerSite } from "../components/learn/learner-site";
import { SiteTitle } from "../components/learn/site-title";
import { useRouter } from "../i18n/navigation";
import { useWriteNow } from "../lib/essays/use-write-now";
import { useTopicOutlineActions } from "../lib/topic-outlines/use-topic-outline-actions";
import { changePlanAction } from "./plan-actions";
import { getStagesHref } from "./stages-hrefs";

type Subject = React.ComponentProps<typeof SubjectScreen>["subject"];

type SharedProps = {
  goalId: string;
  hasMindMaps: boolean;
  syllabus: SubjectSyllabus;
  tutor: TutorViewer;
};

type SubjectData = SharedProps & {
  subjects: Subject[];
  missing: React.ReactNode;
  fallbackTitle: string;
};

const Subjects = createContext<SubjectData | null>(null);

export function SubjectProvider({
  children,
  ...data
}: SubjectData & { children: React.ReactNode }) {
  return <Subjects value={data}>{children}</Subjects>;
}

export function SubjectScreenClient() {
  const { subject: key } = useParams<{ subject: string }>();
  const data = use(Subjects);

  if (!data) {
    return null;
  }

  const { subjects, missing, fallbackTitle, ...props } = data;

  const subject = findSubjectPage({
    name: decodeURIComponent(key),
    subjects,
    writtenPractice: props.syllabus.writtenPractice,
  });

  return (
    <>
      <SiteTitle>{subject?.shortName ?? fallbackTitle}</SiteTitle>
      {subject ? <ChosenSubject {...props} subject={subject} /> : missing}
    </>
  );
}

/** "Ask" opens the buddy's conversation; only what the learner sends there is answered. */
function ChosenSubject({
  goalId,
  hasMindMaps,
  subject,
  syllabus,
  tutor,
}: SharedProps & { subject: Subject }) {
  const t = useExtracted();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { places } = useLearnerSite();
  const writeNow = useWriteNow();
  const hear = useHearMissions();
  const outlineActions = useTopicOutlineActions(goalId);
  const subjectKey = subject.key;

  const target = useMemo(
    () => ({ goalId, kind: "subject" as const, subjectKey }),
    [goalId, subjectKey],
  );

  const change = async (operations: PathLearnerOperation[]) => {
    const outcome = await hear(changePlanAction(goalId, operations));
    const changed = outcome !== null && outcome.status !== "refused";

    if (changed) {
      router.refresh();
    }

    return changed;
  };

  return (
    <TopicOutlineProvider value={outlineActions}>
      <LearnerTutorScope {...tutor} isModule={namesModules(syllabus.goal.kind)} target={target}>
        <SubjectScreen
          actions={{
            restore: (areas) => change([{ areas, kind: "restoreAreas" }]),
            setWrittenCadence: (cadence) => change([{ cadence, kind: "setWrittenCadence" }]),
            write: (taskKey) => writeNow({ goalId, taskKey }),
          }}
          ask={<AskTutorEntry />}
          hrefs={{
            answer: (attemptId) => `/essay/answers/${attemptId}`,
            ...(searchParams.get("from") === "exam"
              ? { back: "/exam", backLabel: t("Your exam") }
              : { back: getStagesHref(subject.key) }),
            chapter: (chapterId) =>
              `/content/chapters/${chapterId}?from=${encodeURIComponent(subject.key)}`,
            essay: (blockId) => `/essay/${encodeURIComponent(blockId)}`,
            mindMaps:
              hasMindMaps && places.mindMaps
                ? (key) => buildSubjectMindMapsHref({ page: "/mind-maps", subject: key })
                : undefined,
          }}
          subject={subject}
          syllabus={syllabus}
        />
      </LearnerTutorScope>
    </TopicOutlineProvider>
  );
}
