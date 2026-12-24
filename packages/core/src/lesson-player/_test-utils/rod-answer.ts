import { type LessonStepAnswer } from "../contract";
import { getPlayableLibraryLesson } from "../get-playable-library-lesson";
import { type PlayableActivityStep, type PlayableLibraryStep } from "../playable-lesson";

/** The rod that moves on the screen as the learner sees it, and the answer that marks it. */
export async function readRodAnswer({ lessonId, stepId }: { lessonId: string; stepId: string }) {
  const loaded = await getPlayableLibraryLesson({ lessonId });

  const shown =
    loaded?.status === "ready" ? loaded.lesson.steps.find((step) => step.id === stepId) : undefined;

  return toRodAnswer(shown);
}

export function toRodAnswer(shown: PlayableLibraryStep | undefined) {
  if (shown?.kind !== "activity" || shown.content.template !== "scene") {
    throw new Error("Expected assigned scene");
  }

  const near = shown.content.fields.rounds[0]?.views?.find((view) => view.positions === "01");

  const moved = near?.drawings.findIndex(
    (drawing, index) => drawing.alt !== near.references[index]?.alt,
  );

  if (moved === undefined || moved < 0) {
    throw new Error("Expected a changed angle");
  }

  const answer: LessonStepAnswer = {
    answer: {
      frames: [{ marked: [moved], none: false, positions: "01", rejected: [], round: 0 }],
      kind: "scene",
    },
    kind: "activity",
  };

  return { answer, content: shown.content satisfies PlayableActivityStep["content"], moved };
}
