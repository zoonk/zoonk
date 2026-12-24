import { type Step, type TransactionClient, listOf } from "@zoonk/db";
import { loadLessonDataTables } from "../../../library/data-tables/load-data-tables";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { type ScreenSnapshot, snapshotSchema } from "./schema";

function provenanceOf({
  generatedAt,
  model,
  promptVersion,
  runId,
}: Pick<Step, "generatedAt" | "model" | "promptVersion" | "runId">) {
  return { generatedAt: generatedAt.toISOString(), model, promptVersion, runId };
}

export async function readLessonScreens(db: TransactionClient, id: string) {
  const lesson = await findLessonScreens(db, id);

  return (
    lesson && {
      ...toScreenLesson(lesson),
      tables: await loadLessonDataTables(id, db),
      teamOnly: lesson.visibility === "private",
    }
  );
}

async function findLessonScreens(db: TransactionClient, id: string) {
  return db.orm.public.Lesson.where({ id })
    .select("language", "summary", "targetLanguage", "title", "visibility")
    .include("sentences", (sentences) =>
      sentences.orderBy((sentence) => sentence.position.asc()).include("sentence"),
    )
    .include("skills", (skills) =>
      skills
        .orderBy([(skill) => skill.createdAt.asc(), (skill) => skill.skillId.asc()])
        .select("skillId"),
    )
    .include("steps", (steps) =>
      steps
        .where(CURRENT_STEPS)
        .orderBy((step) => step.position.asc())
        .include("item", (itemRows) =>
          itemRows.select("content", "format", "id", "retiredAt", "skillId"),
        )
        .include("optionPictures", (optionPictures) =>
          optionPictures.orderBy((optionPicture) => optionPicture.optionId.asc()),
        )
        .include("sources", (sources) => sources.orderBy((source) => source.sourceId.asc())),
    )
    .include("words", (words) => words.orderBy((word) => word.position.asc()).include("word"))
    .first();
}

function toScreenLesson(lesson: NonNullable<Awaited<ReturnType<typeof findLessonScreens>>>) {
  const before = snapshotSchema.parse({
    screens: lesson.steps.map((step) => ({
      ...step,
      pictureAvailableAt: step.pictureAvailableAt?.toISOString() ?? null,
      pictureRemovedAt: step.pictureRemovedAt?.toISOString() ?? null,
      provenance: provenanceOf(step),
    })),
    sentences: lesson.sentences.map((link) => ({
      ...link,
      ...link.sentence,
      distractors: listOf(link.distractors),
      ordersOwedAt: link.ordersOwedAt?.toISOString() ?? null,
      otherSentenceOrders: listOf(link.otherSentenceOrders),
      otherTranslationOrders: listOf(link.otherTranslationOrders),
      translationDistractors: listOf(link.translationDistractors),
    })),
    summary: lesson.summary,
    version: lesson.steps[0]?.version ?? 0,
    words: lesson.words.map((link) => ({
      ...link,
      ...link.word,
      distractors: listOf(link.distractors),
    })),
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

const NO_SCREENS: ScreenSnapshot = {
  screens: [],
  sentences: [],
  summary: null,
  version: 0,
  words: [],
};

/** A lesson that's being added, which has no row to read yet. */
export function toNewScreenLesson(
  lesson: Pick<ScreenLesson, "language" | "skillIds" | "targetLanguage" | "title">,
): ScreenLesson {
  return { ...lesson, before: NO_SCREENS, items: new Map(), tables: [] };
}

export type ScreenLesson = Omit<
  NonNullable<Awaited<ReturnType<typeof readLessonScreens>>>,
  "language" | "targetLanguage" | "teamOnly"
> & { language: string; targetLanguage: string | null };
