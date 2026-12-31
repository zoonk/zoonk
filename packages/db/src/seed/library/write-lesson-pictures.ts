import { toSlug } from "@zoonk/utils/string";
import { type TransactionClient, eq, tables } from "../../index";
import { SEED_PROVENANCE } from "../_utils/provenance";
import { seedId } from "../_utils/seed-id";
import { type SeedCourse } from "./types";

const STYLE_VERSION = 3;

/** Main serves the files, and core completes their address (`toLessonIcon`). */
function getUrl(name: string, size: 96 | 256): string {
  return `/lesson-icons/${toSlug(name)}-${size}.webp`;
}

export function listCoverPictures(courses: readonly SeedCourse[]): string[] {
  return courses.flatMap(({ covers }) => Object.values(covers).map(({ picture }) => picture));
}

/** Every picture's id by its name. One the database already has, drawn by the app, stays as it is. */
export async function writeLessonPictures({
  db,
  names: asked,
}: {
  db: TransactionClient;
  names: readonly string[];
}): Promise<ReadonlyMap<string, string>> {
  const names = [...new Set(asked)].toSorted();

  await Promise.all(
    names.map((name) => {
      const data = {
        smallUrl: getUrl(name, 96),
        status: "completed" as const,
        styleVersion: STYLE_VERSION,
        url: getUrl(name, 256),
        ...SEED_PROVENANCE,
      };

      return db
        .insert(tables.lessonIcons)
        .values({ id: seedId(`lessonIcon:${name}`), name, ...data })
        .onConflictDoUpdate({
          set: data,
          setWhere: eq(tables.lessonIcons.runId, SEED_PROVENANCE.runId),
          target: tables.lessonIcons.name,
        });
    }),
  );

  const icons = await db.query.lessonIcons.findMany({
    columns: { id: true, name: true },
    where: { name: { in: names } },
  });

  return new Map(icons.map(({ id, name }) => [name, id]));
}
