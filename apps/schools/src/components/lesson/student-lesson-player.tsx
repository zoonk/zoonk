"use client";

import { type LessonEnd as End, createStudentAdapters } from "@/lib/lesson/student-lesson-requests";
import { type StudentLesson } from "@zoonk/core/schools/work/student-lesson";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { isHeardStep } from "@zoonk/player/lesson/heard/heard-step";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useCallback, useMemo, useState } from "react";
import { TaskHand } from "../safety/raised-hand";
import { renderSignStep } from "../signing/sign-step";
import { SigningChoice, renderSigningMenuItem } from "../signing/signing-choice";
import { renderLessonEnd } from "./lesson-end";
import { SchoolLessonVisit } from "./school-lesson-visit";

const HAND = <TaskHand />;

type PlayedLesson = StudentLesson & { onPath: Parameters<typeof renderLessonEnd>[0]["onPath"] };

function StudentLessonVisit({
  assignmentId,
  classSubjectId,
  courseId,
  isAiOn,
  isHeard: isListening,
  learnerId,
  lesson,
  onPath,
  run,
  version,
}: PlayedLesson) {
  const [end, setEnd] = useState<End | null>(null);
  const isHeard = lesson.steps.some((step) => isHeardStep(step));

  const adapters = useMemo(
    () =>
      createStudentAdapters({
        given: { assignmentId, classSubjectId, courseId, learnerId, lessonId: lesson.id, version },
        isAiOn,
        isListening,
        onEnd: setEnd,
      }),
    [assignmentId, classSubjectId, courseId, isAiOn, isListening, learnerId, lesson.id, version],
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
        isHeard,
        onPath,
        onRetry,
        title: lesson.title,
      }),
    [classSubjectId, courseId, end, isHeard, lesson.title, onPath],
  );

  return (
    <SchoolLessonVisit
      adapters={adapters}
      completion={completion}
      exit="/today"
      headerEnd={HAND}
      learnerId={learnerId}
      lesson={lesson}
      renderHeaderItem={renderSignStep}
      renderSettingItem={renderSigningMenuItem}
      run={run}
    />
  );
}

/**
 * The shared player for a lesson a school gave. A tablet goes from hand to hand, so "I can't talk now" and
 * the like last for one visit.
 */
export function StudentLessonPlayer(props: PlayedLesson) {
  const { bfcacheId } = useRouter();

  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <SigningChoice key={`${props.assignmentId}:${bfcacheId}`} signing={props.signing}>
          <StudentLessonVisit {...props} />
        </SigningChoice>
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
