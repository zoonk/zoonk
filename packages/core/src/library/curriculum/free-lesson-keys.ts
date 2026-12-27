import "server-only";
import { db } from "@zoonk/db";

/** A lesson set aside still holds its key, so a new one of the same name gets this run's own. */
export async function withFreeLessonKeys<Lesson extends { identityKey: string }>({
  language,
  lessons,
  runId,
}: {
  language: string;
  lessons: readonly Lesson[];
  runId: string;
}): Promise<Lesson[]> {
  const identityKeys = lessons.map(({ identityKey }) => identityKey);

  const held = await db.query.lessons.findMany({
    columns: { identityKey: true },
    where: { identityKey: { in: identityKeys }, language, setAsideAt: { isNotNull: true } },
  });

  const taken = new Set(held.map(({ identityKey }) => identityKey));

  return lessons.map((lesson) => ({
    ...lesson,
    identityKey: taken.has(lesson.identityKey)
      ? `${lesson.identityKey}:${runId}`
      : lesson.identityKey,
  }));
}
