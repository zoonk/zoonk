import "server-only";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { drawnLessonSchema } from "@zoonk/ai/tasks/drawn-lesson/drawn-lesson-schema";
import { StepKind } from "@zoonk/db/enums";
import { z } from "zod";
import { drawingPartsSchema } from "../../content-fixes/handlers/lesson-screens/schema";
import { drawingBookSchema } from "../../library/drawings/drawing-contract";

/** @internal */
export const DRAWN_LESSONS = join(import.meta.dirname, "drawn");

/** In place of the drawing's id, which each database gives its own. */
export const DRAWING_ID = "00000000-0000-4000-8000-000000000162";

const screenSchema = z.strictObject({
  content: z.record(z.string(), z.json()),
  ideaIndex: z.int().nullable(),
  kind: z.enum(StepKind),
});

/** Its map, with the name of each idea's picture. */
const mapSchema = z.strictObject({
  ideas: z.array(z.looseObject({ icon: z.string().optional() })),
  shape: z.literal("hub"),
  what: z.string(),
});

/** Written by `pnpm --filter @zoonk/core seed:draw`, never by hand. */
const madeSchema = z.strictObject({
  book: drawingBookSchema,
  /** Every library picture it shows. */
  icons: z.array(z.string()),
  screens: z.array(screenSchema),
  summary: mapSchema,
});

/** A sample company's lesson: what a run makes it from, and what came out, since the seed has no browser. */
const drawnLessonFileSchema = z.strictObject({
  brief: z.record(z.string(), z.json()),
  language: z.string(),
  made: madeSchema.nullable(),
  parts: drawingPartsSchema.nullable(),
  program: z.string(),
  words: drawnLessonSchema,
});

type DrawnLessonFile = z.output<typeof drawnLessonFileSchema>;

export function readDrawnLesson(key: string): DrawnLessonFile {
  const file = readFileSync(join(DRAWN_LESSONS, `${key}.json`), "utf8");
  return drawnLessonFileSchema.parse(JSON.parse(file));
}

/**
 * Keeps what came out of a lesson beside what it's made from, with nothing in it that's one database's own.
 *
 * @internal
 */
export function saveDrawnLesson(
  key: string,
  {
    drawingId,
    made,
    ...file
  }: Omit<DrawnLessonFile, "made"> & { drawingId: string; made: unknown },
): void {
  const shared: unknown = JSON.parse(JSON.stringify(made).replaceAll(drawingId, DRAWING_ID));
  const text = JSON.stringify({ ...file, made: madeSchema.parse(shared) });
  writeFileSync(join(DRAWN_LESSONS, `${key}.json`), `${text}\n`);
}
