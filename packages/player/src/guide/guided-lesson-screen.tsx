"use client";

import { Suspense } from "react";
import { ActivityCanvasSkeleton } from "../activities/_components/activity-canvas";
import { exerciseDraft } from "../lesson/_utils/lesson-place";
import { useLessonPlayer } from "../lesson/lesson-player-context";
import { type GuidedStep, getGuidedStep, hasGuide } from "./guide-work";
import { type NotebookGuide } from "./lesson-guide";
import { lessonGuide } from "./load-lesson-guide";

/** The step in view, while its guide is what plays it. */
export function useGuidedStep(): GuidedStep | null {
  const { screen, state } = useLessonPlayer();
  const { step } = screen;

  // Trying a tool again goes straight to it: the story was read.
  if (!step || screen.practicingAgain) {
    return null;
  }

  if (screen.leaveStory && hasGuide(step)) {
    return step;
  }

  return getGuidedStep(step, {
    answer: state.answers[step.id],
    draft: exerciseDraft(state, step.id)?.work,
  });
}

function LessonTurns({ step }: { step: GuidedStep }) {
  const { LessonGuide } = lessonGuide.useRequiredModule();
  return <LessonGuide step={step} />;
}

export function GuidedLessonScreen({ step }: { step: GuidedStep }) {
  return (
    <Suspense fallback={<ActivityCanvasSkeleton />}>
      <LessonTurns step={step} />
    </Suspense>
  );
}

type NotebookProps = React.ComponentProps<typeof NotebookGuide>;

function NotebookTurns(props: NotebookProps) {
  const { NotebookGuide: Guide } = lessonGuide.useRequiredModule();
  return <Guide {...props} />;
}

export function GuidedNotebookScreen(props: NotebookProps) {
  return (
    <Suspense fallback={<ActivityCanvasSkeleton />}>
      <NotebookTurns {...props} />
    </Suspense>
  );
}
