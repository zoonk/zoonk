import "server-only";
import { db } from "@zoonk/db";
import { z } from "zod";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { drawingBookSchema } from "./drawing-contract";
import { drawingOfScreens } from "./drawing-of-screens";
import { type LessonDrawing } from "./lesson-drawing";

const savedIconsSchema = z.record(z.string(), z.string());

/** Null once nothing names the drawing any more. */
export async function loadDrawing(id: string): Promise<LessonDrawing | null> {
  const row = await db.query.lessonDrawings.findFirst({
    columns: { book: true, icons: true },
    where: { id },
  });

  if (!row) {
    return null;
  }

  const named = savedIconsSchema.parse(row.icons);
  const icons = await loadLessonIcons(Object.values(named));

  return {
    ...drawingBookSchema.parse(row.book),
    icons: Object.fromEntries(
      Object.entries(named).map(([name, iconId]) => [name, icons.get(iconId) ?? null]),
    ),
    id,
  };
}

/** The drawing these screens teach on, or null when they have none. */
export async function loadLessonDrawing(steps: readonly unknown[]): Promise<LessonDrawing | null> {
  const id = drawingOfScreens(steps);
  return id === null ? null : loadDrawing(id);
}
