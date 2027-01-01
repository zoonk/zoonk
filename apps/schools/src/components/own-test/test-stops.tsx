"use client";

import { SchoolLink } from "@/components/app/school-link";
import { type TestToTake } from "@zoonk/core/schools/tests/own-test";
import { EnterLink } from "@zoonk/learn/_components/enter-button";
import {
  TaskActionLabel,
  TaskActions,
  TaskStopMessage,
} from "@zoonk/learn/_components/task-layout";
import { TaskFrame } from "@zoonk/learn/shell/task-frame";
import { CalendarDaysIcon, CheckIcon, HomeIcon, LockIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { EndLabel } from "../lesson/course-end";
import { TaskHeaderEnd } from "../safety/raised-hand";

/** What stands where the questions would be: before its time, after it, or once it's handed in. */
export function TestStop({
  hasLost = false,
  isHeard = false,
  resultsHref,
  state,
}: {
  /** It ended before everything they said got there. */
  hasLost?: boolean;
  /** Whoever took it doesn't read yet. */
  isHeard?: boolean;
  /** Once their teacher shared what everyone got. */
  resultsHref: string | null;
  state: Exclude<TestToTake["state"], "open">;
}) {
  const t = useExtracted();

  const { icon, title } = {
    closed: { icon: <LockIcon aria-hidden="true" />, title: t("This test has closed") },
    done: {
      icon: <CheckIcon aria-hidden="true" />,
      title: t({ description: "A student finished their test.", message: "Handed in" }),
    },
    early: { icon: <CalendarDaysIcon aria-hidden="true" />, title: t("This test isn’t open yet") },
  }[hasLost ? "closed" : state];

  return (
    <TaskFrame
      exitHref="/today"
      footer={
        <TaskActions>
          <EnterLink href={resultsHref ?? "/today"} link={SchoolLink}>
            <EndLabel icon={HomeIcon} isHeard={isHeard}>
              {resultsHref
                ? t({
                    description:
                      "[own-test] On a button, after a student's own test: opens how they did.",
                    message: "See how it went",
                  })
                : t("Today")}
            </EndLabel>
          </EnterLink>
        </TaskActions>
      }
      headerEnd={<TaskHeaderEnd />}
    >
      <div className="flex flex-1 flex-col gap-6 pt-4 pb-8">
        <TaskStopMessage
          description={hasLost ? t("Your last answers couldn’t be saved.") : undefined}
          heading="h1"
          icon={icon}
          title={title}
        />
      </div>
    </TaskFrame>
  );
}

/** Their session ended in the middle of it. The test goes on where it was once they're back. */
export function SignInAgain() {
  const t = useExtracted();

  return (
    <TaskFrame
      exitHref="/today"
      footer={
        <TaskActions>
          <EnterLink href="/student" link={SchoolLink}>
            <TaskActionLabel>{t("Log in")}</TaskActionLabel>
          </EnterLink>
        </TaskActions>
      }
      headerEnd={<TaskHeaderEnd />}
    >
      <div className="flex flex-1 flex-col gap-6 pt-4 pb-8">
        <TaskStopMessage
          description={t("Your answers are safe on this device.")}
          heading="h1"
          icon={<LockIcon aria-hidden="true" />}
          title={t("Log in to continue")}
        />
      </div>
    </TaskFrame>
  );
}
