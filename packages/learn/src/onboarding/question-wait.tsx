"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { type ReactNode, createContext, use } from "react";
import { EnterLink } from "../_components/enter-button";
import { StatusRegion } from "../_components/status-region";
import { usePressGuard } from "../_utils/use-press-guard";
import { type GenerationRun } from "../generation/generation-run";
import { LearnLink } from "../learn-link";
import { useSampleLessons } from "../sample-lessons/sample-lessons";
import { WaitLessons } from "../wait/wait-lessons";
import { TryLessonRow } from "../wait/wait-strip";
import {
  ONBOARDING_ACTION_LINK_CLASS,
  OnboardingActions,
  OnboardingColumn,
  OnboardingPrimaryButton,
  OnboardingSecondaryButton,
} from "./onboarding-frame";
import { SetupStrip } from "./steps/setup-strip";
import { type SetupWait } from "./steps/setup-wait";

/** Lesson 1 on its way behind a setup question, as the question's screen draws it. */
export type QuestionWait = {
  /** The learner chose to go on with the questions, so Start waits on the strip. */
  answersFirst: boolean;
  goalKind: GoalPathView["kind"];
  lessonHref: (lessonId: string) => string;
  onAnswerFirst: () => void;
  onTry: () => void;
  run: GenerationRun | null;
  /** The learner came to answer the questions, so answering is the main action. */
  tailor: boolean;
  wait: SetupWait;
};

const QuestionWaitContext = createContext<QuestionWait | null>(null);

export function QuestionWaitProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: QuestionWait | null;
}) {
  return <QuestionWaitContext value={value}>{children}</QuestionWaitContext>;
}

/** Over the question: what's on its way, and the lessons to play meanwhile one tap away. */
export function QuestionWaitStrip() {
  const value = use(QuestionWaitContext);
  return value && <ShownStrip {...value} />;
}

function ShownStrip({ goalKind, lessonHref, onTry, run, wait }: QuestionWait) {
  const t = useExtracted();
  const ready = wait.kind === "lessonReady";
  // The row keeps its place when lesson 1 becomes ready, so the question under it never moves.
  const openedReady = useFirstValue(ready);
  const offersLessons = useSampleLessons().length > 0 && !openedReady;

  return (
    <>
      <StatusRegion className="sr-only">
        {ready && !openedReady && t("Lesson 1 is ready")}
      </StatusRegion>
      <SetupStrip
        arrives={!openedReady}
        goalKind={goalKind}
        lessonHref={lessonHref}
        run={run}
        wait={wait}
      >
        {offersLessons && <TryLessonRow onOpen={onTry} />}
      </SetupStrip>
    </>
  );
}

function getStartHref(value: QuestionWait | null): string | null {
  return value?.wait.kind === "lessonReady" && !value.answersFirst
    ? value.lessonHref(value.wait.lesson.id)
    : null;
}

/** The question's own actions, until lesson 1 is ready and Start takes their place. */
export function QuestionWaitActions({ children }: { children: ReactNode }) {
  const t = useExtracted();
  const value = use(QuestionWaitContext);
  const href = getStartHref(value);
  const pressGuard = usePressGuard(href ?? "question", { arrives: href !== null });
  const start = t("Start lesson 1");

  const answer = t({
    description:
      "Button beside Start lesson 1: go on with the question on screen before opening the lesson.",
    message: "Answer first",
  });

  return (
    <div className="contents" {...pressGuard}>
      {!value || !href ? (
        children
      ) : (
        <OnboardingActions>
          {value.tailor ? (
            <>
              <LearnLink className={ONBOARDING_ACTION_LINK_CLASS.other} href={href} lessonWritten>
                {start}
              </LearnLink>
              <OnboardingPrimaryButton onClick={value.onAnswerFirst}>
                {answer}
              </OnboardingPrimaryButton>
            </>
          ) : (
            <>
              <OnboardingSecondaryButton onClick={value.onAnswerFirst}>
                {answer}
              </OnboardingSecondaryButton>
              <EnterLink href={href} lessonWritten>
                {start}
              </EnterLink>
            </>
          )}
        </OnboardingActions>
      )}
    </div>
  );
}

/** In the question's place while the learner picks a lesson to try; Back returns to the question. */
export function QuestionWaitLessons({ subject, value }: { subject: string; value: QuestionWait }) {
  const t = useExtracted();
  const { goalKind, lessonHref, run, wait } = value;
  const opened = useFirstValue(wait.kind);
  const pressGuard = usePressGuard(wait.kind, { arrives: true });

  return (
    <OnboardingColumn
      bar={
        wait.kind === "lessonReady" && (
          <div className="contents" {...pressGuard}>
            <OnboardingActions>
              <EnterLink href={lessonHref(wait.lesson.id)} lessonWritten>
                {t("Start lesson 1")}
              </EnterLink>
            </OnboardingActions>
          </div>
        )
      }
    >
      <WaitLessons
        strip={
          <SetupStrip
            arrives={wait.kind !== opened}
            goalKind={goalKind}
            lessonHref={lessonHref}
            run={run}
            wait={wait}
          />
        }
        subject={subject}
      >
        {null}
      </WaitLessons>
    </OnboardingColumn>
  );
}
