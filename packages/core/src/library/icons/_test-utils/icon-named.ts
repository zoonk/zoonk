import { type GenerationStatus, db, tables } from "@zoonk/db";

/** The icon library's row for a name other tests may have added too. */
export async function iconNamed(name: string, status: GenerationStatus = "completed") {
  await db
    .insert(tables.lessonIcons)
    .values({
      name,
      runId: "test",
      smallUrl: `https://example.test/${name}-96.webp`,
      status,
      styleVersion: 1,
      tags: [],
      url: `https://example.test/${name}-256.webp`,
    })
    .onConflictDoUpdate({ set: { status }, target: tables.lessonIcons.name });
}
