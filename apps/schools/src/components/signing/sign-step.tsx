"use client";

import { type PlayableLibraryStep } from "@zoonk/core/lesson-player/playable-lesson";
import { SignWords } from "./sign-words";
import { readStepWords } from "./signed-words";

/** Signs the step of a lesson that's on screen, from a slot of the shared player's header. */
export function renderSignStep(step: PlayableLibraryStep | null) {
  return <SignWords words={step && readStepWords(step)} />;
}
