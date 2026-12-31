import "server-only";
import { db } from "@zoonk/db";
import { cacheLife } from "next/cache";
import { type LessonIcon } from "../../library/icons/lesson-icon-contract";
import { toLessonIcon } from "../../library/icons/to-lesson-icon";
import { COVER_DRAWINGS, type CoverChoice, type CoverDrawing, OWN_PICTURE } from "./cover-drawings";

const NAMES: ReadonlySet<string> = new Set(COVER_DRAWINGS);

/** Each of these drawings by its name. Any other text among them, such as `OWN_PICTURE`, has none. */
export async function findCoverDrawings(
  names: readonly string[],
): Promise<ReadonlyMap<string, LessonIcon>> {
  const drawn = [...new Set(names)].filter((name) => NAMES.has(name));

  if (drawn.length === 0) {
    return new Map();
  }

  const icons = await db.query.lessonIcons.findMany({
    columns: { name: true, smallUrl: true, url: true },
    where: { name: { in: drawn }, status: "completed" },
  });

  return new Map(
    icons.flatMap(({ name, ...files }) => {
      const drawing = toLessonIcon(files);
      return drawing ? [[name, drawing] as const] : [];
    }),
  );
}

export type NamedDrawing = { drawing: LessonIcon; name: CoverDrawing };

export async function findNamedDrawing(cover: CoverChoice | null): Promise<NamedDrawing | null> {
  if (!cover || cover === OWN_PICTURE) {
    return null;
  }

  const drawing = (await findCoverDrawings([cover])).get(cover);
  return drawing ? { drawing, name: cover } : null;
}

/** What a team picks a cover from, in its order. */
export async function listCoverDrawings(): Promise<NamedDrawing[]> {
  "use cache";
  cacheLife("catalog");

  const drawings = await findCoverDrawings(COVER_DRAWINGS);

  return COVER_DRAWINGS.flatMap((name) => {
    const drawing = drawings.get(name);
    return drawing ? [{ drawing, name }] : [];
  });
}
