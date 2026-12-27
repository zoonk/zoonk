import "server-only";
import { db } from "@zoonk/db";
import { z } from "zod";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { type PlayableLibraryStep } from "../../lesson-player/playable-lesson";
import { drawingBookSchema } from "./drawing-contract";
import { type LessonDrawing } from "./lesson-drawing";

const savedIconsSchema = z.record(z.string(), z.string());

function drawingOf(step: PlayableLibraryStep): string | null {
  if (step.kind === "explanation") {
    const { drawn } = step.content;
    return drawn && drawn.kind !== "uses" ? drawn.drawing : null;
  }

  return step.kind === "activity" && step.content.template === "categorize"
    ? (step.content.fields.drawn?.drawing ?? null)
    : null;
}

/** The drawing these screens teach on, or null when they have none. */
export async function loadLessonDrawing(
  steps: readonly PlayableLibraryStep[],
): Promise<LessonDrawing | null> {
  const [id] = steps.flatMap((step) => drawingOf(step) ?? []);
  const row = id ? await db.query.lessonDrawings.findFirst({ where: { id } }) : null;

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
    id: row.id,
  };
}
