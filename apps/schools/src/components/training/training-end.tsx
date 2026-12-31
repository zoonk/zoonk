"use client";

import { SchoolLink } from "@/components/app/school-link";
import { getTrainingLessonPath } from "@/lib/library-paths";
import { getCertificateUrl } from "@/lib/training/certificate-url";
import { type TrainingLessonEnd } from "@/lib/training/training-requests";
import { type TrainingLessonPage } from "@zoonk/core/schools/training/get-training";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import { TASK_WRAPPING_ACTION_CLASS, TaskActionLabel } from "@zoonk/learn/_components/task-layout";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { buttonVariants } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";
import { useExtracted } from "next-intl";
import { CourseEnd, DoneLink } from "../lesson/course-end";
import { LessonResult } from "../lesson/lesson-result";

const HOME = "/library/training";

function TrainingEnd({
  completion,
  courseId,
  end,
  next,
  onRetry,
  title,
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> &
  Pick<TrainingLessonPage, "courseId" | "next"> & {
    end: TrainingLessonEnd | null;
    title: string;
  }) {
  const t = useExtracted();

  if (end?.certificate && !next && completion.status === "saved") {
    return (
      <CourseEnd
        action={
          <a
            className={cn(buttonVariants({ size: "xl" }), TASK_WRAPPING_ACTION_CLASS)}
            href={getCertificateUrl(end.certificate.code)}
          >
            <TaskActionLabel>{t("Open certificate")}</TaskActionLabel>
          </a>
        }
        certificate={end.certificate}
        href={HOME}
      />
    );
  }

  return (
    <LessonResult
      completion={completion}
      finished={end?.finished}
      next={next?.title}
      onRetry={onRetry}
      title={title}
    >
      {next && <DoneLink href={HOME} />}
      {/* oxlint-disable-next-line zoonk/main-action-in-bar -- `LessonResult` puts it in the bar. */}
      <EnterLink
        href={next ? getTrainingLessonPath({ courseId, lessonId: next.id }) : HOME}
        link={SchoolLink}
      >
        <TaskActionLabel>
          {next
            ? t("Next lesson")
            : t({
                description: "[button] Leaves a finished lesson for the Today page.",
                message: "Done",
              })}
        </TaskActionLabel>
      </EnterLink>
    </LessonResult>
  );
}

/** For the player's own end slot, which takes a function. */
export function renderTrainingEnd(props: React.ComponentProps<typeof TrainingEnd>) {
  return <TrainingEnd {...props} />;
}
