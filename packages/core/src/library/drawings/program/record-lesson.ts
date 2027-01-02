import "server-only";
import { type DrawnLesson } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { statesOf } from "../check-drawn-lesson";
import { sayOnDrawing } from "../drawing-words";
import { type RecordedDrawing, recordDrawing } from "./record-drawing";

/** The drawing at every place the lesson shows, saying what the lesson says on it. */
export async function recordLesson(program: string, lesson: DrawnLesson): Promise<RecordedDrawing> {
  const recorded = await recordDrawing(program, statesOf(lesson));
  return lesson.drawn ? sayOnDrawing(recorded, lesson.drawn) : recorded;
}
