import { type LessonContentStepName } from "@zoonk/core/library/generation/generation-steps";
import { type GenerationKindDefinition } from "./generation-kinds";

export const lesson = {
  phases: [
    { id: "plan", seconds: 40 },
    { id: "write", seconds: 50 },
    { id: "mark", seconds: 10 },
    { alongside: true, id: "draw", seconds: 45 },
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
