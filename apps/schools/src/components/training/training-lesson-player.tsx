"use client";

import { type TrainingLessonEnd, createTrainingAdapters } from "@/lib/training/training-requests";
import { type TrainingLessonPage } from "@zoonk/core/schools/training/get-training";
import { SpeechPlayerProvider } from "@zoonk/learn/speech/speech-player-provider";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { VisitChoicesProvider } from "@zoonk/player/preview/visit-choices";
import { useCallback, useMemo, useState } from "react";
import { SchoolLessonVisit } from "../lesson/school-lesson-visit";
import { renderTrainingEnd } from "./training-end";

type Props = TrainingLessonPage & { schoolId: string };

function TrainingLessonVisit({ courseId, learnerId, lesson, next, run, schoolId, version }: Props) {
  const [end, setEnd] = useState<TrainingLessonEnd | null>(null);

  const adapters = useMemo(
    () =>
      createTrainingAdapters({
        courseId,
        learnerId,
        lessonId: lesson.id,
        onEnd: setEnd,
        schoolId,
        version,
      }),
    [courseId, learnerId, lesson.id, schoolId, version],
  );

  const completion = useCallback<
    NonNullable<React.ComponentProps<typeof SchoolLessonVisit>["completion"]>
  >(
    ({ completion: saved, onRetry }) =>
      renderTrainingEnd({ completion: saved, courseId, end, next, onRetry, title: lesson.title }),
    [courseId, end, lesson.title, next],
  );

  return (
    <SchoolLessonVisit
      adapters={adapters}
      completion={completion}
      exit="/library/training"
      learnerId={learnerId}
      lesson={lesson}
      run={run}
    />
  );
}

/** A lesson a teacher takes for themselves, in the player their students have. */
export function TrainingLessonPlayer(props: Props) {
  const { bfcacheId } = useRouter();

  return (
    <VisitChoicesProvider>
      <SpeechPlayerProvider voice={null}>
        <TrainingLessonVisit key={`${props.lesson.id}:${bfcacheId}`} {...props} />
      </SpeechPlayerProvider>
    </VisitChoicesProvider>
  );
}
