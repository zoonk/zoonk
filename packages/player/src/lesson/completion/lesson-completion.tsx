"use client";

import { lazy } from "react";
import { useLessonPlayer, useLessonPlayerConfig } from "../lesson-player-context";
import { LessonCompletionReady } from "./lesson-completion-ready";
import { useCompletionProps } from "./use-completion-props";

const LessonCompletionMoment = lazy(() =>
  import("./lesson-completion-moment").then((mod) => ({ default: mod.LessonCompletionMoment })),
);

export function LessonCompletion() {
  const { slots, soundsEnabled } = useLessonPlayerConfig();
  const { actions, state } = useLessonPlayer();
  const props = useCompletionProps();

  if (state.completion?.status === "ready") {
    return <LessonCompletionReady onFinish={actions.retryCompletion} />;
  }

  if (!props) {
    return null;
  }

  const end = { ...props, soundsEnabled };

  if (slots.completion) {
    return slots.completion(end);
  }

  const story = <LessonCompletionMoment {...end} />;
  return slots.completionProviders ? slots.completionProviders(story, soundsEnabled) : story;
}
