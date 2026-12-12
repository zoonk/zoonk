"use client";

import { TaskLayer } from "@zoonk/ui/components/task-layer";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";
import { TaskHeaderTitle, type TaskSegment } from "../_components/task-header";
import { TestWaysOut } from "../_components/test-ways-out";
import { useTestFacts } from "../placement-test/use-test-facts";
import { TaskFrame } from "../shell/task-frame";
import { type TestQuestionTop, useOnboardingScreen } from "./onboarding-host";

const PERCENT = 100;

function toSegments({ answered, total }: Pick<TestQuestionTop, "answered" | "total">) {
  return Array.from({ length: Math.max(total, answered + 1) }, (_, index): TaskSegment => {
    if (index < answered) {
      return "done";
    }

    return index === answered ? "current" : "ahead";
  });
}

/**
 * `OnboardingColumn` for a test that's open: the lesson player's frame over the page the test
 * started from. A question names what it tests in the header, over one segment a question; the
 * wait and the result keep only ✕, since their own title is the screen's.
 */
export function OnboardingTaskScreen({
  backHref,
  bar,
  children,
  className,
  ...props
}: React.ComponentProps<"section"> & { backHref: string; bar?: ReactNode }) {
  const facts = useTestFacts();
  const { bar: top, notice } = useOnboardingScreen();
  const { test } = top;
  const stop = test?.onStop;

  return (
    <TaskLayer>
      <TaskFrame
        bar={bar}
        beforeExit={() => {
          top.onClose?.();
          return null;
        }}
        bodyAs="section"
        exitAsk={stop && <TestWaysOut hint={test.stopHint} onStop={stop} waits={test.stopWaits} />}
        exitHref={backHref}
        exitToApp
        headerTitle={test && <TaskHeaderTitle title={test.title} />}
        progress={
          test && {
            groups: test.groups,
            label: facts.question({ number: test.answered + 1, total: test.total }),
            segments: toSegments(test),
            value: test.total > 0 ? (test.answered / test.total) * PERCENT : 0,
          }
        }
      >
        {notice}

        <section
          className={cn("flex min-w-0 flex-1 flex-col gap-6", className)}
          data-slot="onboarding-column"
          {...props}
        >
          {children}
        </section>
      </TaskFrame>
    </TaskLayer>
  );
}
