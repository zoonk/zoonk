"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useExtracted } from "next-intl";
import { type ReactNode } from "react";
import { EnterLink } from "../_components/enter-button";
import { usePressGuard } from "../_utils/use-press-guard";
import { useSampleLessons } from "../sample-lessons/sample-lessons-context";
import { WaitLessons } from "../wait/wait-lessons";
import { LessonOneReadyStatus, TryLessonRow } from "../wait/wait-strip";
import { OnboardingActions, OnboardingColumn } from "./onboarding-frame";
import { type QuestionWait, QuestionWaitContext } from "./question-wait";
import { SetupStrip } from "./steps/setup-strip";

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

export function QuestionWaitProvider({
  children,
  value,
}: {
  children: ReactNode;
  value: QuestionWait | null;
}) {
  return (
    <QuestionWaitContext value={value && { ...value, strip: <ShownStrip {...value} /> }}>
      {children}
    </QuestionWaitContext>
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
