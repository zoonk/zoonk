"use client";

import { MainTutorScope, type TutorViewer } from "@/components/learn/main-ask-tutor";
import { useRouter } from "@/i18n/navigation";
import { useWriteNow } from "@/lib/essays/use-write-now";
import { useTopicOutlineActions } from "@/lib/topic-outlines/use-topic-outline-actions";
import { type LearnerPlanOperation } from "@zoonk/core/plans/plan-contract";
import { type SyllabusSubject } from "@zoonk/core/view-models/syllabus/syllabus-contract";
import { buildSubjectMindMapsHref } from "@zoonk/learn/mind-maps/_utils/mind-map-urls";
import { namesModules } from "@zoonk/learn/syllabus/names-modules";
import { SubjectScreen, type SubjectSyllabus } from "@zoonk/learn/syllabus/subject-screen";
import { TopicOutlineProvider } from "@zoonk/learn/topic-outline/topic-outline-actions";
import { AskTutorEntry } from "@zoonk/player/questions/ask-tutor";
import { useMemo } from "react";
import { changePlanAction } from "../journey-actions";

/**
 * "Ask" opens the buddy's conversation; only what the learner sends there is answered. The page
 * places it twice (the bar on a phone, a row in the side column from wide screens), so both open
 * the one conversation.
 */
export function SubjectScreenClient({
  goalId,
  hasMindMaps,
  subject,
  syllabus,
  tutor,
}: {
  goalId: string;
  hasMindMaps: boolean;
  subject: SyllabusSubject;
  syllabus: SubjectSyllabus;
  tutor: TutorViewer;
}) {
  const router = useRouter();
  const writeNow = useWriteNow();
  const outlineActions = useTopicOutlineActions(goalId);
  const subjectKey = subject.key;

  const target = useMemo(
    () => ({ goalId, kind: "subject" as const, subjectKey }),
    [goalId, subjectKey],
  );

  const change = async (operations: LearnerPlanOperation[]) => {
    const outcome = await changePlanAction(goalId, operations);
    const changed = outcome !== null && outcome.status !== "refused";

    if (changed) {
      router.refresh();
    }

    return changed;
  };

  return (
    <TopicOutlineProvider value={outlineActions}>
      <MainTutorScope {...tutor} isModule={namesModules(syllabus.goal.kind)} target={target}>
        <SubjectScreen
          actions={{
            restore: (areas) => change([{ areas, kind: "restoreAreas" }]),
            setWrittenCadence: (cadence) => change([{ cadence, kind: "setWrittenCadence" }]),
            write: () => writeNow({ goalId }),
          }}
          ask={<AskTutorEntry size="task" />}
          hrefs={{
            adjust: "/plan",
            answer: (attemptId) => `/essay/answers/${attemptId}`,
            back: "/plan",
            chapter: (chapterId) =>
              `/content/chapters/${chapterId}?from=${encodeURIComponent(subject.key)}`,
            essay: (blockId) => `/essay/${encodeURIComponent(blockId)}`,
            mindMaps: hasMindMaps
              ? (key) => buildSubjectMindMapsHref({ page: "/mind-maps", subject: key })
              : undefined,
          }}
          subject={subject}
          syllabus={syllabus}
        />
      </MainTutorScope>
    </TopicOutlineProvider>
  );
}
