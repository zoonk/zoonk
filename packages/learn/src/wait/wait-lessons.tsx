"use client";

import { type ReactNode, useId } from "react";
import {
  OnboardingHeading,
  OnboardingSubject,
  OnboardingTitle,
} from "../onboarding/onboarding-frame";
import {
  SampleLessonRows,
  useSampleLessons,
  useTryLessonWords,
} from "../sample-lessons/sample-lessons";

/**
 * A wait with nothing to ask: its strip, then real lessons to play meanwhile. Where none can be
 * played, the column holds the wait's own progress instead (`children`).
 */
export function WaitLessons({
  children,
  strip,
  subject,
}: {
  children: ReactNode;
  strip: ReactNode;
  /** What the learner waits for, over the title, where no other title on the screen says it. */
  subject?: string;
}) {
  const title = useTryLessonWords();
  const titleId = useId();

  if (useSampleLessons().length === 0) {
    return children;
  }

  return (
    <>
      {strip}
      <div className="flex flex-col gap-3">
        <OnboardingHeading>
          {subject && <OnboardingSubject>{subject}</OnboardingSubject>}
          <OnboardingTitle id={titleId}>{title}</OnboardingTitle>
        </OnboardingHeading>
        <SampleLessonRows labelledBy={titleId} />
      </div>
    </>
  );
}
