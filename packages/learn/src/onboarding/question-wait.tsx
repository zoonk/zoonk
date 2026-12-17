"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { useExtracted } from "next-intl";
import { type ReactNode, createContext, use } from "react";
import { EnterLink } from "../_components/enter-button";
import { usePressGuard } from "../_utils/use-press-guard";
import { type GenerationRun } from "../generation/generation-run";
import { OnboardingActions } from "./onboarding-frame";
import { type SetupWait } from "./steps/setup-wait";

export type QuestionWait = {
  goalKind: GoalPathView["kind"];
  lessonHref: (lessonId: string) => string;
  onTry: () => void;
  run: GenerationRun | null;
  /** The learner came to answer the questions, so answering is the main action. */
  tailor: boolean;
  wait: SetupWait;
};

/**
 * The wait over a question, with its strip already drawn by whoever provides it, so a question
 * shown without a wait, such as an unclear goal's on `/start`, never loads the strip.
 */
export const QuestionWaitContext = createContext<(QuestionWait & { strip: ReactNode }) | null>(
  null,
);

/** What the wait shows now: a touch counts for the bar only while it still shows the same. */
export function useQuestionWaitKind(): SetupWait["kind"] | null {
  return use(QuestionWaitContext)?.wait.kind ?? null;
}

export function QuestionWaitStrip() {
  return use(QuestionWaitContext)?.strip ?? null;
}

/** Lesson 1 ready over a question nobody touched: starting it is the bar's one action. */
function getStartHref(value: QuestionWait | null, touched: boolean): string | null {
  return value?.wait.kind === "lessonReady" && !value.tailor && !touched
    ? value.lessonHref(value.wait.lesson.id)
    : null;
}

/**
 * The question's own actions, or "Start lesson 1" alone once lesson 1 is ready, until the learner
 * picks or types an answer here. The tailor path keeps the question's actions: the strip plays it.
 */
export function QuestionWaitActions({
  children,
  touched,
}: {
  children: ReactNode;
  touched: boolean;
}) {
  const t = useExtracted();
  const value = use(QuestionWaitContext);
  const href = getStartHref(value, touched);
  const pressGuard = usePressGuard(href ?? "question", { arrives: href !== null });

  return (
    <div className="contents" {...pressGuard}>
      {href ? (
        <OnboardingActions>
          <EnterLink href={href} lessonWritten>
            {t("Start lesson 1")}
          </EnterLink>
        </OnboardingActions>
      ) : (
        children
      )}
    </div>
  );
}
