import { type LessonContentStepName } from "@zoonk/core/library/generation/generation-steps";
import { type GenerationKindDefinition } from "./generation-kinds";

export const lesson = {
  // Most lessons are drawn before they're written; the others are written, marked and then drawn.
  phases: [
    { id: "plan", seconds: 30 },
    { id: "draw", seconds: 90 },
    { alongside: true, id: "write", seconds: 60 },
    { alongside: true, id: "mark", optional: true, seconds: 10 },
  ],
  steps: {
    drawPictures: "draw",
    joinRunningLesson: "join",
    lessonReady: "done",
    markLesson: "mark",
    planLesson: "plan",
    writeLesson: "write",
  },
} as const satisfies GenerationKindDefinition<
  LessonContentStepName,
  "draw" | "mark" | "plan" | "write"
>;
