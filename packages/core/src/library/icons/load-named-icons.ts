import "server-only";
import { db } from "@zoonk/db";
import { type LessonIcon } from "./lesson-icon-contract";
import { toLessonIcon } from "./to-lesson-icon";

/** The library's pictures by their names. One that isn't drawn here is left out. */
export async function loadNamedIcons(
  names: readonly (string | null)[],
): Promise<ReadonlyMap<string, LessonIcon>> {
  const wanted = [...new Set(names.flatMap((name) => name ?? []))];

  if (wanted.length === 0) {
    return new Map();
  }

  const icons = await db.query.lessonIcons.findMany({
    columns: { name: true, smallUrl: true, url: true },
    where: { name: { in: wanted }, status: "completed" },
  });

  return new Map(
    icons.flatMap(({ name, ...files }): [string, LessonIcon][] => {
      const icon = toLessonIcon(files);
      return icon ? [[name, icon]] : [];
    }),
  );
}
