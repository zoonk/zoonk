import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { useExtracted } from "next-intl";
import { WorkEnd } from "../work/work-end";

/** A lesson's end once it's saved, and what holds its place until then. */
export function LessonResult({
  children,
  completion,
  finished,
  onRetry,
  ...end
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> &
  Omit<React.ComponentProps<typeof WorkEnd>, "finished"> & {
    children: React.ReactNode;
    finished?: FinishedLesson;
  }) {
  const t = useExtracted();

  if (completion.status === "failed") {
    return <FailedMoment failures={completion.failures} onRetry={onRetry} />;
  }

  if (completion.status === "saving" || !finished) {
    return <PendingMoment action={t("Next lesson")} />;
  }

  return (
    <>
      <WorkEnd finished={finished} {...end} />
      <TaskActionBar>
        <TaskActions>{children}</TaskActions>
      </TaskActionBar>
    </>
  );
}
