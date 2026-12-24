"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type LessonEnd as End, createStudentAdapters } from "@/lib/lesson/student-lesson-requests";
import { type StudentLesson } from "@zoonk/core/schools/work/student-lesson";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import {
  LessonPlayerProvider,
  type LessonPlayerProviderProps,
} from "@zoonk/player/lesson/lesson-player-provider";
import { LessonPlayerShell } from "@zoonk/player/lesson/lesson-player-shell";
import { type LessonPlayerRoutes } from "@zoonk/player/lesson/lesson-player-types";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useMemo, useState } from "react";
import { renderTalkMenuItem } from "../safety/talk-menu";
import { SignStep } from "../signing/sign-step";
import { renderLessonEnd } from "./lesson-end";

/** Every way out of a school's lesson is the student's own Today. The rest of these are never shown. */
const ROUTES: LessonPlayerRoutes = {
  exit: "/today",
  exitTo: null,
  mistakes: "/today",
  nextLesson: null,
  seePlan: () => "/today",
  signUp: "/today",
};

function StudentLessonVisit({
  assignmentId,
  classSubjectId,
  courseId,
  isAiOn,
  learnerId,
  lesson,
  run,
  signing,
  version,
}: StudentLesson) {
  const [end, setEnd] = useState<End | null>(null);

  const adapters = useMemo(
    () =>
      createStudentAdapters({
        given: { assignmentId, classSubjectId, courseId, learnerId, lessonId: lesson.id, version },
        isAiOn,
        onEnd: setEnd,
      }),
    [assignmentId, classSubjectId, courseId, isAiOn, learnerId, lesson.id, version],
  );

  const slots = useMemo<LessonPlayerProviderProps["slots"]>(
    () => ({
      completion: ({ completion, onRetry }) =>
        renderLessonEnd({
          classSubjectId,
          completion,
          courseId,
          end,
          onRetry,
          title: lesson.title,
        }),
      completionKeepsHeader: true,
      completionTitled: true,
      renderHeaderItem: (step) => signing && <SignStep signing={signing} step={step} />,
      reportMenuItem: renderTalkMenuItem,
    }),
    [classSubjectId, courseId, end, lesson.title, signing],
  );

  return (
    <LessonPlayerProvider
      adapters={adapters}
      lesson={lesson}
      linkComponent={SchoolLink}
      optionalStepIds={run?.optionalStepIds}
      outline
      place={run?.place}
      resume={run?.answers}
      routes={ROUTES}
      showsStreak={false}
      slots={slots}
      soundsEnabled
      viewer={{ learnerId }}
    >
      <LessonPlayerShell />
    </LessonPlayerProvider>
  );
}

/**
 * The shared player for a lesson a school gave. A tablet goes from hand to hand, so "I can't talk now" and
 * the like last for one visit.
 */
export function StudentLessonPlayer(props: StudentLesson) {
  const { bfcacheId } = useRouter();

  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <StudentLessonVisit key={`${props.assignmentId}:${bfcacheId}`} {...props} />
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
