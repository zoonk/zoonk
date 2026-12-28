"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type BoardLesson } from "@zoonk/core/schools/room/board-lesson";
import { isHeardStep } from "@zoonk/player/lesson/heard/heard-step";
import { LessonScreenView } from "@zoonk/player/lesson/lesson-screen-view";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassSteps } from "./class-steps";

export function ShowLesson({
  classSubjectId,
  exit,
  shown: { className, lesson, version },
}: {
  classSubjectId: string;
  /** Where they were when they picked it. */
  exit: string;
  shown: BoardLesson;
}) {
  const t = useExtracted();
  const [at, setAt] = useState(0);
  const [said, setSaid] = useState(0);
  const [isAnswered, setIsAnswered] = useState(false);
  const { steps } = lesson;
  const screen = { ...lesson, steps: steps.slice(at, at + 1) };
  const step = steps[at];
  const isHeard = isHeardStep(step);

  const right =
    isHeard && step.kind === "check"
      ? step.content.options.findIndex(({ isCorrect }) => isCorrect)
      : null;

  const shownRight = isAnswered ? right : null;

  return (
    <ClassSteps
      at={at}
      board={{ screen, step: null }}
      className={className}
      classSubjectId={classSubjectId}
      doneHref={exit}
      exitHref={exit}
      heard={
        isHeard
          ? {
              onAgain: () => {
                setIsAnswered(false);
                setSaid(said + 1);
              },
              onAnswer: right === null || isAnswered ? null : () => setIsAnswered(true),
              right: shownRight,
              said,
            }
          : undefined
      }
      label={t("Lesson")}
      length={steps.length}
      onAt={(next) => {
        setAt(next);
        setIsAnswered(false);
      }}
      wish={{
        answer: shownRight === null ? null : { right: shownRight },
        at,
        lessonId: lesson.id,
        said,
        version,
      }}
    >
      {(turn) => (
        <LessonScreenView
          heard={{ right: shownRight, turn }}
          lesson={screen}
          linkComponent={SchoolLink}
        />
      )}
    </ClassSteps>
  );
}
