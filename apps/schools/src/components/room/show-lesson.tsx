"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type BoardLesson } from "@zoonk/core/schools/room/board-lesson";
import { LessonScreenView } from "@zoonk/player/lesson/lesson-screen-view";
import { useExtracted } from "next-intl";
import { useState } from "react";
import { ClassSteps } from "./class-steps";

export function ShowLesson({
  classSubjectId,
  shown: { classId, className, lesson, version },
}: {
  classSubjectId: string;
  shown: BoardLesson;
}) {
  const t = useExtracted();
  const [at, setAt] = useState(0);
  const { steps } = lesson;
  const exit = `/classes/${classId}/ask` as const;
  const screen = { ...lesson, steps: steps.slice(at, at + 1) };

  return (
    <ClassSteps
      at={at}
      board={{ screen, step: null }}
      className={className}
      classSubjectId={classSubjectId}
      doneHref={exit}
      exitHref={exit}
      label={t("Lesson")}
      length={steps.length}
      onAt={setAt}
      wish={{ at, lessonId: lesson.id, version }}
    >
      <LessonScreenView lesson={screen} linkComponent={SchoolLink} />
    </ClassSteps>
  );
}
