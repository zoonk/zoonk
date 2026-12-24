"use client";

import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { type Signing } from "@zoonk/core/schools/places/signing-schema";
import { SignWords } from "./sign-words";
import { readStepWords } from "./signed-words";

/** Signs the step of a lesson that's on screen. */
export function SignStep({
  signing,
  step,
}: {
  signing: Signing;
  step: PlayableLibraryStep | null;
}) {
  return <SignWords signing={signing} words={step && readStepWords(step)} />;
}
