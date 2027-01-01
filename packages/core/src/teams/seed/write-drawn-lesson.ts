import "server-only";
import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { writeLessonPictures } from "@zoonk/db/seed";
import { mapJsonStrings } from "@zoonk/utils/json";
import { saveDrawing } from "../../library/drawings/save-drawing";
import { DRAWING_ID, readDrawnLesson } from "./drawn-lesson-file";

/** What went into a seeded row, as the rest of the seed says it. */
const PROVENANCE = {
  generatedAt: new Date(0),
  model: "seed",
  promptVersion: "seed",
  runId: "seed",
};

/** Writes one of a sample company's lessons as a run would leave it, from what's ready-made in `drawn`. */
export async function writeDrawnLesson({
  key,
  lessonId,
}: {
  key: string;
  lessonId: string;
}): Promise<void> {
  // Two sample companies can have the same course, whose lessons are the same rows.
  if ((await db.$count(tables.steps, eq(tables.steps.lessonId, lessonId))) > 0) {
    return;
  }

  const { brief, made, parts, program, words } = readDrawnLesson(key);

  if (!made) {
    throw new Error(`${key} isn't drawn yet: pnpm --filter @zoonk/core seed:draw`);
  }

  const { book, icons: names, screens, summary } = made;
  const ids = await writeLessonPictures({ db, named: names });

  const icons = Object.fromEntries(
    names.flatMap((name) => (ids.has(name) ? [[name, ids.get(name) ?? ""]] : [])),
  );

  const drawingId = randomUUID();

  const { skills, ...lesson } = foundRow(
    await db.query.lessons.findFirst({ where: { id: lessonId }, with: { skills: true } }),
  );

  await db.transaction(async (tx) => {
    await saveDrawing(tx, {
      drawing: { book, icons, id: drawingId, parts, program, provenance: PROVENANCE, words },
      lessonId,
    });

    await tx
      .insert(tables.steps)
      .values(
        screens.map(({ content, ideaIndex, kind }, position) => ({
          content: mapJsonStrings(content, (text) => (text === DRAWING_ID ? drawingId : text)),
          kind,
          lessonId,
          marks:
            ideaIndex === null
              ? undefined
              : { example: null, iconId: null, iconPending: false, ideaIndex, underline: null },
          position,
          skillId: skills[0]?.skillId ?? null,
          ...PROVENANCE,
        })),
      );

    await tx
      .update(tables.lessons)
      .set({
        contentStatus: "completed",
        spec: {
          brief,
          canDo: lesson.canDo ?? lesson.title,
          description: lesson.description,
          estimatedMinutes: lesson.estimatedMinutes,
          screens: [],
          skills: [
            {
              description: lesson.description,
              example: lesson.description,
              hard: false,
              name: lesson.title,
              topic: lesson.title,
              useCase: lesson.description,
            },
          ],
          title: lesson.title,
        },
        specStatus: "completed",
        summary: {
          ...summary,
          ideas: summary.ideas.map(({ icon, ...idea }) => ({
            ...idea,
            ...(icon && { iconId: icons[icon] }),
          })),
        },
      })
      .where(eq(tables.lessons.id, lessonId));
  });
}
