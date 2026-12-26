import { type FinishedLesson } from "@zoonk/core/schools/work/finish-lesson";
import { TaskActionBar, TaskActions, TaskBody } from "@zoonk/learn/_components/task-layout";
import { FailedMoment } from "@zoonk/learn/session/failed-moment";
import { MomentHeader } from "@zoonk/learn/session/moment-header";
import { PendingMoment } from "@zoonk/learn/session/pending-moment";
import { type LessonEndSlotProps } from "@zoonk/player/lesson/lesson-player-context";
import { useExtracted } from "next-intl";
import { AnswerMarks } from "../work/answer-marks";

/** What they did and what's next. No score, no prize and nothing to come back for. */
export function LessonResult({
  cheer,
  children,
  completion,
  finished,
  next,
  onRetry,
  title,
}: Pick<LessonEndSlotProps, "completion" | "onRetry"> & {
  cheer?: React.ReactNode;
  children: React.ReactNode;
  finished?: FinishedLesson;
  next?: string;
  title: string;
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
      <TaskBody className="gap-8">
        {cheer}
        <MomentHeader title={title} />
        <AnswerMarks finished={finished} />
        {next && (
          <p className="flex flex-col gap-1">
            <span className="text-muted-foreground text-sm">{t("Next lesson")}</span>
            <span className="text-base font-medium text-pretty">{next}</span>
          </p>
        )}
      </TaskBody>
      <TaskActionBar>
        <TaskActions>{children}</TaskActions>
      </TaskActionBar>
    </>
  );
}
