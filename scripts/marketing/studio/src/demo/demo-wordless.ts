import { type DrawingArea, drawingAreaSchema } from "@zoonk/core/library/drawings/drawing-contract";
import {
  type LessonDrawing,
  lessonDrawingSchema,
} from "@zoonk/core/library/drawings/lesson-drawing";
import saved from "./drawings/wordless.json";

const PREFIX = "drawing-";
const DRAWING_ID = "00000000-0000-4000-a000-0000000000d1";
const drawings = new Map<string, { drawing: object; part: object }>(Object.entries(saved));

/** A real lesson's drawing at the end of a press, without its words, and the part worth showing. */
export function findDemoDrawing(
  screen: string,
): { drawing: LessonDrawing; part: DrawingArea } | null {
  const found = screen.startsWith(PREFIX) && drawings.get(screen.slice(PREFIX.length));

  return found
    ? {
        drawing: lessonDrawingSchema.parse({ ...found.drawing, id: DRAWING_ID }),
        part: drawingAreaSchema.parse(found.part),
      }
    : null;
}
