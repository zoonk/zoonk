"use client";

import { type LessonEnd as End, createStudentAdapters } from "@/lib/lesson/student-lesson-requests";
import { type StudentLesson } from "@zoonk/core/schools/work/student-lesson";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useCallback, useMemo, useState } from "react";
import { renderTalkMenuItem } from "../safety/talk-menu";
import { SignStep } from "../signing/sign-step";
import { renderLessonEnd } from "./lesson-end";
import { SchoolLessonVisit } from "./school-lesson-visit";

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

  const completion = useCallback<
    NonNullable<React.ComponentProps<typeof SchoolLessonVisit>["completion"]>
  >(
    ({ completion: saved, onRetry }) =>
      renderLessonEnd({
        classSubjectId,
        completion: saved,
        courseId,
        end,
        onRetry,
        title: lesson.title,
      }),
    [classSubjectId, courseId, end, lesson.title],
  );

  const renderHeaderItem = useCallback<
    NonNullable<React.ComponentProps<typeof SchoolLessonVisit>["renderHeaderItem"]>
  >((step) => signing && <SignStep signing={signing} step={step} />, [signing]);

  return (
    <SchoolLessonVisit
      adapters={adapters}
      completion={completion}
      exit="/today"
      learnerId={learnerId}
      lesson={lesson}
      renderHeaderItem={renderHeaderItem}
      reportMenuItem={renderTalkMenuItem}
      run={run}
    />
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
