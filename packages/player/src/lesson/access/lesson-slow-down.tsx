"use client";

import { TaskActionBar, TaskActions, TaskStopMessage } from "@zoonk/learn/_components/task-layout";
import { MS_PER_SECOND } from "@zoonk/utils/date";
import { HourglassIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useEffect, useState } from "react";
import { PlayerContentFrame } from "../../components/step-layouts";
import { useLessonPlayer } from "../lesson-player-context";

/** A lesson that can't open: what stopped, one line, and its one way on in the bar where "Check" is. */
export function AccessLayout({
  actions,
  description,
  heading,
  icon,
  title,
}: {
  actions?: React.ReactNode;
  description?: string;
  heading?: "h1" | "h2";
  icon: React.ReactNode;
  title: string;
}) {
  return (
    <>
      <PlayerContentFrame
        className="flex flex-1 flex-col gap-6 pt-4 pb-8"
        data-slot="lesson-access"
      >
        <TaskStopMessage description={description} heading={heading} icon={icon} title={title} />
      </PlayerContentFrame>

      {actions && (
        <TaskActionBar data-slot="lesson-access-bar">
          <TaskActions>{actions}</TaskActions>
        </TaskActionBar>
      )}
    </>
  );
}

export function LessonSlowDown({ retryAfterSeconds }: { retryAfterSeconds: number }) {
  const t = useExtracted();
  const { retryStart } = useLessonPlayer().actions;
  const [secondsLeft, setSecondsLeft] = useState(retryAfterSeconds);

  useEffect(() => {
    if (secondsLeft <= 0) {
      retryStart();
      return;
    }

    const timeout = globalThis.setTimeout(() => setSecondsLeft(secondsLeft - 1), MS_PER_SECOND);
    return () => globalThis.clearTimeout(timeout);
  }, [retryStart, secondsLeft]);

  return (
    <AccessLayout
      description={t(
        "You opened a lot of lessons quickly. This one opens on its own in {seconds, plural, =0 {# seconds} one {# second} other {# seconds}}.",
        { seconds: Math.max(secondsLeft, 0) },
      )}
      icon={<HourglassIcon aria-hidden="true" />}
      title={t("Take a short break")}
    />
  );
}
