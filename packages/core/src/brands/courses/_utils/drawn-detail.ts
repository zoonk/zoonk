import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { db } from "@zoonk/db";
import { drawingOfScreens } from "../../../library/drawings/drawing-of-screens";
import {
  type DrawnLine,
  type DrawnScreenLines,
  listDrawnLines,
  listDropNeeds,
} from "../../../library/drawings/drawn-lines";
import { type LessonDrawing } from "../../../library/drawings/lesson-drawing";
import { loadDrawing } from "../../../library/drawings/load-lesson-drawing";
import { type DropNeed, canGoWithout } from "../../../library/drawings/what-can-go";

/** A lesson on a drawing, as somebody who writes it edits it: only words, and what it can do without. */
export type DrawnDetail = {
  drawing: LessonDrawing;
  map: DrawnLine[];
  /** What has to stay, whatever else goes. */
  needs: DropNeed[];
  /** One for each of the lesson's screens, in order. */
  screens: DrawnScreenLines[];
  version: number;
};

/** Null for a lesson that's on no drawing, whose screens are edited one by one. */
export async function readDrawnDetail(
  steps: readonly { content: unknown; version: number }[],
): Promise<DrawnDetail | null> {
  const id = drawingOfScreens(steps);

  if (!id) {
    return null;
  }

  const [drawing, row] = await Promise.all([
    loadDrawing(id),
    db.query.lessonDrawings.findFirst({ columns: { words: true }, where: { id } }),
  ]);

  if (!drawing || !row) {
    return null;
  }

  const words = drawnLessonSchema.parse(row.words);
  const { map, screens } = listDrawnLines(words);

  const needs = listDropNeeds(words);

  return {
    drawing,
    map,
    needs,
    screens: screens.map(({ drop, lines }) => ({
      ...(drop && canGoWithout(needs, [drop]) && { drop }),
      lines,
    })),
    version: steps[0]?.version ?? 0,
  };
}
