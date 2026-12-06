import { type Step, type TransactionClient } from "@zoonk/db";
import { loadLessonDataTables } from "../../../../library/lessons/_utils/data-table-loaders";
import { CURRENT_STEPS } from "../../../../library/lessons/lesson-versions";
import { snapshotSchema } from "./schema";

function provenanceOf({
  generatedAt,
  model,
  promptVersion,
  runId,
}: Pick<Step, "generatedAt" | "model" | "promptVersion" | "runId">) {
  return { generatedAt: generatedAt.toISOString(), model, promptVersion, runId };
}

export async function readLessonScreens(db: TransactionClient, id: string) {
  const [lesson, tables] = await Promise.all([findLessonScreens(db, id), loadLessonDataTables(id)]);

  if (!lesson) {
    return null;
  }

  return { ...toScreenLesson(lesson), tables };
}

async function findLessonScreens(db: TransactionClient, id: string) {
  return db.lesson.findUnique({
    select: {
      language: true,
      sentences: { include: { sentence: true }, orderBy: { position: "asc" } },
      skills: { orderBy: [{ createdAt: "asc" }, { skillId: "asc" }], select: { skillId: true } },
      steps: {
        include: {
          item: {
            select: { content: true, format: true, id: true, retiredAt: true, skillId: true },
          },
          optionPictures: { orderBy: { optionId: "asc" } },
          sources: { orderBy: { sourceId: "asc" } },
          variants: { orderBy: [{ kind: "asc" }, { key: "asc" }] },
        },
        orderBy: { position: "asc" },
        where: CURRENT_STEPS,
      },
      summary: true,
      targetLanguage: true,
      title: true,
      words: { include: { word: true }, orderBy: { position: "asc" } },
    },
    where: { id },
  });
}

function toScreenLesson(lesson: NonNullable<Awaited<ReturnType<typeof findLessonScreens>>>) {
  const before = snapshotSchema.parse({
    screens: lesson.steps.map((step) => ({
      ...step,
      pictureAvailableAt: step.pictureAvailableAt?.toISOString() ?? null,
      pictureRemovedAt: step.pictureRemovedAt?.toISOString() ?? null,
      provenance: provenanceOf(step),
      variants: step.variants.map((variant) => ({ ...variant, provenance: provenanceOf(variant) })),
    })),
    sentences: lesson.sentences.map((link) => ({
      ...link,
      ...link.sentence,
      ordersOwedAt: link.ordersOwedAt?.toISOString() ?? null,
    })),
    summary: lesson.summary,
    version: lesson.steps[0]?.version ?? 0,
    words: lesson.words.map((link) => ({ ...link, ...link.word })),
  });

  return {
    before,
    items: new Map(lesson.steps.flatMap(({ item }) => (item ? [[item.id, item] as const] : []))),
    language: lesson.language,
    skillIds: lesson.skills.map((link) => link.skillId),
    targetLanguage: lesson.targetLanguage,
    title: lesson.title,
  };
}
export type ScreenLesson = NonNullable<Awaited<ReturnType<typeof readLessonScreens>>>;
