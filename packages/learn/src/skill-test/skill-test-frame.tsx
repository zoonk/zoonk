"use client";

import { MS_PER_SECOND } from "@zoonk/utils/date";
import { useExtracted } from "next-intl";
import { ClockFace, TaskClock } from "../_components/task-clock";
import { type TaskSegment } from "../_components/task-header";
import { useOffline } from "../_utils/use-connection";
import { getTestProgress } from "../questions/test-progress";
import { TaskExitDialog } from "../shell/task-exit-dialog";
import { TaskFrame } from "../shell/task-frame";
import { useSkillTestName } from "./skill-test-names";
import { type SkillTestView } from "./skill-test-types";

const LANGUAGE_PARTS = 2;

/** Where the learner is, and nothing about how they're doing. `answered` counts only the questions. */
export function useSkillTestProgress(
  { answered, stage, target, total }: SkillTestView,
  { isComplete = false }: { isComplete?: boolean } = {},
): { groups?: number[]; label: string; segments: TaskSegment[]; value: number } {
  const t = useExtracted();
  const isLanguage = target.kind === "languageLevel";
  const parts = isLanguage ? total + LANGUAGE_PARTS : total;
  const at = isComplete ? parts : answered + (stage === "speaking" ? 1 : 0);
  const current = Math.min(at + 1, parts);

  return {
    groups: isLanguage ? [total, 1, 1] : undefined,
    label: isLanguage
      ? t("Part {current, number} of {total, number}", { current, total: parts })
      : t("Question {current, number} of {total, number}", { current, total: parts }),
    ...getTestProgress({ answered: at, total: parts }),
  };
}

function SittingClock({
  deadline,
  secondsLeft,
}: {
  deadline: number | null;
  secondsLeft: number | null;
}) {
  return deadline === null ? (
    <ClockFace ms={(secondsLeft ?? 0) * MS_PER_SECOND} />
  ) : (
    <TaskClock deadline={deadline} />
  );
}

/**
 * A sitting's frame: the time left and its place. Its ✕ asks first, saying whether the clock runs on
 * after they leave.
 */
export function SkillTestFrame({
  clock,
  deadline,
  exitHref,
  view,
  ...frame
}: Omit<
  React.ComponentProps<typeof TaskFrame>,
  "confirmExit" | "exitDialog" | "exitHref" | "exitToApp" | "headerTitle" | "progress"
> & {
  /** A clock of its own, as the call's; else the sitting's. */
  clock?: React.ReactNode;
  /** Null while the clock is stopped for something of ours that failed. */
  deadline: number | null;
  /** Null while leaving would lose what's being said. */
  exitHref: string | null;
  view: SkillTestView;
}) {
  const t = useExtracted();
  const { level, title } = useSkillTestName()(view);

  return (
    <TaskFrame
      {...frame}
      confirmExit={{
        cancel: t({
          description: "Stays in a test somebody was about to leave. A button.",
          message: "Keep going",
        }),
        confirm: t("Leave"),
        description:
          deadline === null
            ? t({
                description: "Under “Leave the test?”, in a test whose clock is stopped.",
                message: "Your time is stopped. Come back any time to finish it.",
              })
            : t({
                description:
                  "Under “Leave the test?”. The test has a time limit that doesn't pause.",
                message: "The clock keeps running. Come back before it ends to go on.",
              }),
        title: t("Leave the test?"),
      }}
      exitDialog={TaskExitDialog}
      exitHref={exitHref}
      exitToApp
      headerTitle={
        <div className="flex min-w-0 flex-col items-center">
          <h1 className="sr-only">{`${title} ${level}`}</h1>
          {clock ?? <SittingClock deadline={deadline} secondsLeft={view.secondsLeft} />}
        </div>
      }
      progress={useSkillTestProgress(view)}
    />
  );
}

/** Said while the connection is gone and nothing has failed yet, so nobody wonders. */
export function ConnectionNote({ kept }: { kept?: string }) {
  const t = useExtracted();
  const offline = useOffline();

  return offline ? (
    <p className="text-destructive-text" role="alert">
      {[t("Connection lost"), kept].filter(Boolean).join(". ")}
    </p>
  ) : null;
}
