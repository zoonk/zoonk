"use client";

import { type ReactNode } from "react";
import { OnboardingHeading, OnboardingTitle } from "../onboarding/onboarding-frame";
import { useOnboardingSection } from "../onboarding/onboarding-host";
import { SampleLessons } from "../sample-lessons/sample-lessons";
import { useSampleLessons } from "../sample-lessons/sample-lessons-context";

/**
 * A wait that offers the lessons to try: what it waits for leads (the goal's name and the strip),
 * and the lessons sit under it as a side offer, titled as on every other screen. Where none can be
 * played meanwhile, the column holds the wait's own progress (`children`).
 */
export function WaitLessons({
  children,
  strip,
  title,
}: {
  children: ReactNode;
  strip: ReactNode;
  /** The goal's name, on a page no other title names it on. */
  title?: string;
}) {
  const embedded = useOnboardingSection();

  if (useSampleLessons().length === 0) {
    return children;
  }

  return (
    <>
      {title && !embedded && (
        <OnboardingHeading>
          <OnboardingTitle>{title}</OnboardingTitle>
        </OnboardingHeading>
      )}
      {strip}
      <SampleLessons />
    </>
  );
}
