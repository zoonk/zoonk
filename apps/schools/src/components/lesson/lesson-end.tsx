"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type LessonEnd as End, openNextLesson } from "@/lib/lesson/student-lesson-requests";
import { EnterButton, EnterLink } from "@zoonk/learn/_components/enter-button";
import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { TASK_WRAPPING_ACTION_CLASS, TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { LessonResult } from "./lesson-result";

function EndActions({
  classSubjectId,
  courseId,
  next,
}: Pick<End, "next"> & { classSubjectId: string; courseId: string | null }) {
  const t = useExtracted();
  const router = useRouter();
  const saveFailed = useChangeSaveFailed();
  const [isOpening, startOpening] = useTransition();

  const done = t({
    description: "[button] Leaves a finished lesson for the Today page.",
    message: "Done",
  });

  if (!next || !courseId) {
    return (
      <EnterLink href="/today" link={SchoolLink}>
        <TaskActionLabel>{done}</TaskActionLabel>
      </EnterLink>
    );
  }

  const open = () =>
    startOpening(async () => {
      const { data: assignmentId } = await safeAsync(() =>
        openNextLesson({ classSubjectId, courseId, lessonId: next.id }),
      );

      if (assignmentId) {
        router.push(`/lesson/${assignmentId}`);
      } else {
        saveFailed();
      }
    });

  return (
    <>
      <SchoolLink
        className={cn(
          buttonVariants({ size: "xl", variant: "outline" }),
          TASK_WRAPPING_ACTION_CLASS,
        )}
        href="/today"
      >
        <TaskActionLabel>{done}</TaskActionLabel>
      </SchoolLink>
      <EnterButton busy={isOpening} onClick={open}>
        <TaskActionLabel>{t("Next lesson")}</TaskActionLabel>
      </EnterButton>
    </>
  );
}

export function renderLessonEnd({
  classSubjectId,
  completion,
  courseId,
  end,
  onRetry,
  title,
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> & {
  classSubjectId: string;
  courseId: string | null;
  end: End | null;
  title: string;
}) {
  const next = end?.next ?? null;

  return (
    <LessonResult
      completion={completion}
      finished={end?.finished}
      next={next?.title}
      onRetry={onRetry}
      title={title}
    >
      <EndActions classSubjectId={classSubjectId} courseId={courseId} next={next} />
    </LessonResult>
  );
}
