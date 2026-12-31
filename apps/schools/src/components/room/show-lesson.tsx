"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type BoardLesson } from "@zoonk/core/schools/room/board-lesson";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { countBeats, getBeatName } from "@zoonk/player/lesson/board-beat";
import { isHeardStep } from "@zoonk/player/lesson/heard/heard-step";
import { LessonScreenView } from "@zoonk/player/lesson/lesson-screen-view";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassSteps } from "./class-steps";
import { useShowAnswer } from "./use-show-answer";

const START = { at: 0, beat: 0, said: 0 };

export function ShowLesson({
  classSubjectId,
  exit,
  shown: { className, lesson, version },
}: {
  classSubjectId: string;
  /** Where they were when they picked it. */
  exit: Parameters<ReturnType<typeof useRouter>["push"]>[0];
  shown: BoardLesson;
}) {
  const t = useExtracted();
  const showAnswer = useShowAnswer();
  const router = useRouter();
  const [place, setPlace] = useState(START);
  const { at, beat, said } = place;
  const { steps } = lesson;
  const screen = { ...lesson, steps: steps.slice(at, at + 1) };
  const step = steps[at];

  return (
    <ClassSteps
      at={at}
      board={{ beat, screen, step: null }}
      className={className}
      classSubjectId={classSubjectId}
      exitHref={exit}
      heard={
        isHeardStep(step)
          ? { onAgain: () => setPlace({ at, beat: 0, said: said + 1 }), said }
          : undefined
      }
      label={t("Lesson")}
      length={steps.length}
      onAt={(next) => setPlace({ at: next, beat: 0, said })}
      onDone={() => router.push(exit)}
      reveal={
        beat < countBeats(step)
          ? {
              name: getBeatName(step) ?? showAnswer,
              onPress: () => setPlace({ ...place, beat: beat + 1 }),
            }
          : null
      }
      wish={{ at, beat, lessonId: lesson.id, said, version }}
    >
      {(turn) => (
        <LessonScreenView beat={beat} lesson={screen} linkComponent={SchoolLink} turn={turn} />
      )}
    </ClassSteps>
  );
}
