"use client";

import { TaskActionBar, TaskActions } from "@zoonk/learn/_components/task-layout";
import { TaskMainButton } from "@zoonk/learn/shell/task-frame";
import { useExtracted } from "next-intl";
import { LessonRouteFrame } from "./lesson-route-frame";

export type WaitState = "notReady" | "gettingReady" | "ready" | "stopped";

function useWaitWords() {
  const t = useExtracted();

  return {
    gettingReady: t("Getting your lesson ready"),
    notReady: t("This lesson isn’t ready yet"),
    ready: t("Your lesson is ready"),
    start: t({
      description: "[start-button] Button to start a lesson once it is ready.",
      message: "Start",
    }),
    stopped: t("We couldn’t get this lesson ready"),
  };
}

export function WaitNote({ state }: { state: WaitState }) {
  const t = useExtracted();
  const title = useWaitWords()[state];

  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-title">{title}</h1>
      {state === "notReady" && (
        <p className="text-muted-foreground text-base leading-relaxed">
          {t("Getting it ready takes a few minutes.")}
        </p>
      )}
      {state === "gettingReady" && (
        <p className="text-muted-foreground text-base leading-relaxed">
          {t("It keeps going if you leave.")}
        </p>
      )}
    </div>
  );
}

export function StartLessonBar({
  busy,
  onStart,
  ready = false,
}: {
  busy: boolean;
  onStart: () => void;
  ready?: boolean;
}) {
  const t = useExtracted();
  const words = useWaitWords();

  return (
    <TaskActionBar>
      <TaskActions>
        <TaskMainButton busy={busy} onClick={onStart}>
          {ready ? words.start : t("Prepare")}
        </TaskMainButton>
      </TaskActions>
    </TaskActionBar>
  );
}

export function RetryBar({ onRetry }: { onRetry?: () => void }) {
  const t = useExtracted();

  return (
    <TaskActionBar>
      <TaskActions>
        <TaskMainButton onClick={() => onRetry?.()}>{t("Try again")}</TaskMainButton>
      </TaskActions>
    </TaskActionBar>
  );
}

/** Written, but the page hasn't shown it yet: Start asks once more. */
export function OpenAgain({
  frame,
  onStart,
}: {
  frame: Omit<React.ComponentProps<typeof LessonRouteFrame>, "children" | "footer" | "lead">;
  onStart: () => void;
}) {
  return (
    <LessonRouteFrame
      {...frame}
      footer={<StartLessonBar busy={false} onStart={onStart} ready />}
      lead={<WaitNote state="ready" />}
    >
      {null}
    </LessonRouteFrame>
  );
}
