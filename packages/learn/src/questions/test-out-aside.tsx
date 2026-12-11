"use client";

import { BookOpenIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { StepRow, StepRows } from "../_components/step-card";
import { type TaskFrameAside } from "../shell/task-frame";

export function useTestOutRule() {
  const t = useExtracted();

  return {
    label: t({
      description:
        'Over a test\'s first question: the score that skips everything the test covers. "It" is a chapter or a language level.',
      message: "100% right skips it all",
    }),
    rule: t("Lessons on what you already know come off your plan. No feedback until the end."),
  };
}

export function useTestOutAside({
  lessonsAhead,
  rule,
  title,
}: {
  lessonsAhead: number;
  rule: string;
  /** What the test covers: a chapter's name, or a language and its level. */
  title: string;
}): TaskFrameAside {
  const t = useExtracted();

  return {
    children: (
      <>
        <StepRows>
          <StepRow>
            <BookOpenIcon aria-hidden="true" />
            <span className="min-w-0 flex-1 font-medium">{title}</span>
            {lessonsAhead > 0 && (
              <span className="text-muted-foreground shrink-0 font-mono text-xs tabular-nums">
                {t("{count, plural, one {# lesson} other {# lessons}}", { count: lessonsAhead })}
              </span>
            )}
          </StepRow>
        </StepRows>

        <p className="text-muted-foreground text-compact leading-5">{rule}</p>
      </>
    ),
    label: t("What a pass skips"),
    title: t("What a pass skips"),
  };
}
