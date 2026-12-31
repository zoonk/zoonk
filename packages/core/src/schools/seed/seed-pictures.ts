import "server-only";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { db, eq, foundRow, sql, tables } from "@zoonk/db";
import { z } from "zod";

const FILE = resolve(import.meta.dirname, "../../../fixtures/school-units/pictures.json");

const picturesSchema = z.array(z.object({ name: z.string(), smallUrl: z.url(), url: z.url() }));

const provenance = { runId: "seed", status: "completed" as const, styleVersion: 1 };

/**
 * The library's own pictures at their public address, on the lessons the sample schools use. Main serves the ones its
 * seed names, and it isn't running beside this app.
 */
export async function seedPictures(
  given: readonly { lessonId: string; picture: string }[],
): Promise<void> {
  const pictures = picturesSchema.parse(JSON.parse(await readFile(FILE, "utf8")));

  await Promise.all(
    pictures.map(({ name, smallUrl, url }) =>
      db
        .insert(tables.lessonIcons)
        .values({ ...provenance, name, smallUrl, url })
        .onConflictDoUpdate({
          set: { smallUrl, url },
          setWhere: sql`${tables.lessonIcons.url} LIKE '/%'`,
          target: tables.lessonIcons.name,
        }),
    ),
  );

  await Promise.all(
    given.map(async ({ lessonId, picture }) => {
      const { id: iconId } = await db.query.lessonIcons
        .findFirst({ columns: { id: true }, where: { name: picture } })
        .then(foundRow);

      await db.update(tables.lessons).set({ iconId }).where(eq(tables.lessons.id, lessonId));
    }),
  );
}
