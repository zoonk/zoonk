import "server-only";
import { db } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import { loadLessonIcons } from "../../lesson-player/_utils/lesson-marks";
import { drawingBookSchema } from "./drawing-contract";
import { drawingOfScreens } from "./drawing-of-screens";
import { findPictureIds } from "./drawing-pictures";
import { screenPicturesSchema } from "./drawn-contract";
import { type LessonDrawing } from "./lesson-drawing";

type NamedIcons = LessonDrawing["icons"];

const savedIconsSchema = z.record(z.string(), z.string());

async function loadNamedIcons(ids: Readonly<Record<string, string>>): Promise<NamedIcons> {
  const icons = await loadLessonIcons(Object.values(ids));

  return Object.fromEntries(
    Object.entries(ids).map(([name, iconId]) => [name, icons.get(iconId) ?? null]),
  );
}

/** Null once nothing names the drawing any more. */
export async function loadDrawing(id: string): Promise<LessonDrawing | null> {
  const row = await db.query.lessonDrawings.findFirst({
    columns: { book: true, icons: true },
    where: { id },
  });

  if (!row) {
    return null;
  }

  return {
    ...drawingBookSchema.parse(row.book),
    icons: await loadNamedIcons(savedIconsSchema.parse(row.icons)),
    id,
  };
}

/** The drawing these screens teach on, or null when they have none. */
export async function loadLessonDrawing(steps: readonly unknown[]): Promise<LessonDrawing | null> {
  const id = drawingOfScreens(steps);
  return id === null ? null : loadDrawing(id);
}

function namedIcons(step: object): string[] {
  const content = "content" in step ? step.content : null;
  const drawn = isJsonObject(content) && screenPicturesSchema.safeParse(content.drawn).data;

  if (!drawn) {
    return [];
  }

  return (drawn.kind === "pictures" ? drawn.pictures : drawn.rows).map(({ icon }) => icon);
}

/** The icons these screens show by name, for a lesson with no drawing to keep them. */
export async function loadScreenIcons(steps: readonly object[]): Promise<NamedIcons | null> {
  const names = steps.flatMap((step) => namedIcons(step));
  return names.length === 0 ? null : loadNamedIcons(await findPictureIds(names));
}
