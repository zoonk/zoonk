import { type LessonDrawing } from "@zoonk/core/library/drawings/lesson-drawing";
import { useLessonPlayerConfig } from "../lesson-player-context";

export function useLessonDrawing(): LessonDrawing {
  const { lesson } = useLessonPlayerConfig();

  if (!lesson.drawing) {
    throw new Error("A drawn screen needs its lesson's drawing");
  }

  return lesson.drawing;
}
