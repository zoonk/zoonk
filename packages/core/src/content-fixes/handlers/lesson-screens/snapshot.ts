import { type Step, type TransactionClient, asc } from "@zoonk/db";
import { findPageKind } from "../../../brands/lessons/_utils/page-kind";
import { loadLessonDataTables } from "../../../library/data-tables/load-data-tables";
import { CURRENT_STEPS } from "../../../library/lessons/lesson-versions";
import { isOurTeamsLesson } from "../../_utils/fix-scope";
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
      page: await findPageKind(db, { courseChapters: { chapter: { lessons: { lessonId: id } } } }),
      tables: await loadLessonDataTables(id, db),
      teamOnly: lesson.visibility === "private",
    }
  );
}

async function findLessonScreens(db: TransactionClient, id: string) {
  return db.query.lessons
    .findFirst({
      columns: {
        language: true,
        summary: true,
        targetLanguage: true,
        title: true,
        visibility: true,
      },
      where: { id },
      with: {
        organization: { columns: { slug: true } },
        sentences: { orderBy: { position: "asc" }, with: { sentence: true } },
        skills: {
          columns: { skillId: true },
          orderBy: (row) => [asc(row.createdAt), asc(row.skillId)],
        },
        steps: {
          orderBy: { position: "asc" },
          where: CURRENT_STEPS,
          with: {
            item: {
              columns: { content: true, format: true, id: true, retiredAt: true, skillId: true },
            },
            optionPictures: { orderBy: { optionId: "asc" } },
            sources: { orderBy: { sourceId: "asc" } },
          },
        },
        words: { orderBy: { position: "asc" }, with: { word: true } },
      },
    })
    .then((row) => row ?? null);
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
      ordersOwedAt: link.ordersOwedAt?.toISOString() ?? null,
    })),
    summary: lesson.summary,
    version: lesson.steps[0]?.version ?? 0,
    words: lesson.words.map((link) => ({ ...link, ...link.word })),
  });

  return {
    before,
    goesToCompanies: isOurTeamsLesson(lesson),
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
  lesson: Pick<ScreenLesson, "language" | "page" | "skillIds" | "targetLanguage" | "title">,
): ScreenLesson {
  return { ...lesson, before: NO_SCREENS, goesToCompanies: true, items: new Map(), tables: [] };
}

export type ScreenLesson = Omit<
  NonNullable<Awaited<ReturnType<typeof readLessonScreens>>>,
  "teamOnly"
>;
