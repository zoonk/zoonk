"use client";

import { type GoalPathView } from "@zoonk/core/goals/goal-contract";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { type ReactNode, createContext, use } from "react";
import { EnterLink } from "../_components/enter-button";
import { usePressGuard } from "../_utils/use-press-guard";
import { type GenerationRun } from "../generation/generation-run";
import { useSampleLessons } from "../sample-lessons/sample-lessons";
import { WaitLessons } from "../wait/wait-lessons";
import { LessonOneReadyStatus, TryLessonRow } from "../wait/wait-strip";
import { OnboardingActions, OnboardingColumn } from "./onboarding-frame";
import { SetupStrip } from "./steps/setup-strip";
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

const QuestionWaitContext = createContext<QuestionWait | null>(null);

/** Tells the question's bar the learner started answering it: its own actions come back. */
const QuestionTouchContext = createContext<(() => void) | null>(null);

export function QuestionTouchProvider({
  children,
  onTouch,
}: {
  children: ReactNode;
  onTouch: () => void;
}) {
  return <QuestionTouchContext value={onTouch}>{children}</QuestionTouchContext>;
}

export function useQuestionTouch(): () => void {
  const touch = use(QuestionTouchContext);
  return () => touch?.();
}

/** What the wait shows now: a touch counts for the bar only while it still shows the same. */
export function useQuestionWaitKind(): SetupWait["kind"] | null {
  return use(QuestionWaitContext)?.wait.kind ?? null;
}

export function QuestionWaitProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: QuestionWait | null;
}) {
  return <QuestionWaitContext value={value}>{children}</QuestionWaitContext>;
}

export function QuestionWaitStrip() {
  const value = use(QuestionWaitContext);
  return value && <ShownStrip {...value} />;
}

function ShownStrip({ goalKind, lessonHref, onTry, run, wait }: QuestionWait) {
  const ready = wait.kind === "lessonReady";
  // The row keeps its place when lesson 1 becomes ready, so the question under it never moves.
  const openedReady = useFirstValue(ready);
  const offersLessons = useSampleLessons().length > 0 && !openedReady;

  return (
    <>
      <LessonOneReadyStatus ready={ready} />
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
        title={subject}
      >
        {null}
      </WaitLessons>
    </OnboardingColumn>
  );
}
