import "server-only";
import { type CourseLevel, db } from "@zoonk/db";
import { scopeIdentityKey } from "@zoonk/utils/identity-key";
import { type LibraryProvenance } from "../_utils/library-rows";
import { getChapterReadingKey } from "../language/reading/reading-lesson-identity";
import { getSceneKey } from "../language/scene-lesson-identity";
import { createLibraryLesson } from "../lessons/create-library-lesson";
import { type CurriculumScope } from "./curriculum-scope";
import { type OutlineChapter } from "./save-outline-chapter";

type ClosingContext = {
  chapterId: string;
  level: CourseLevel;
  provenance: LibraryProvenance;
  scope: CurriculumScope;
};

/** The chapter's lessons without the ones it closes with, which have identities of their own. */
export function listTaughtLessons(chapter: OutlineChapter) {
  return chapter.lessons.filter((lesson) => !lesson.reading && !lesson.scene);
}

/** Its words are the outline's until it's written. */
async function saveClosingLesson({
  chapterId,
  identityKey,
  lesson,
  level,
  provenance,
  scope: { language, ownerId, readerStage, targetLanguage },
  skillIds,
}: ClosingContext & {
  identityKey: string;
  lesson: OutlineChapter["lessons"][number];
  skillIds: string[];
}): Promise<string> {
  const saved = await createLibraryLesson({
    canDo: lesson.canDo,
    description: lesson.description,
    estimatedMinutes: lesson.estimatedMinutes,
    homeChapterId: chapterId,
    identityKey,
    language,
    level,
    ownerId,
    provenance,
    skillIds,
    stage: readerStage,
    targetLanguage,
    title: lesson.title,
  });

  return saved.lesson.id;
}

/**
 * The scene practices everything its chapter taught, so an answer in it counts for those skills.
 */
async function listTaughtSkillIds(lessonIds: readonly string[]): Promise<string[]> {
  const rows = await db.query.lessonSkills.findMany({
    columns: { skillId: true },
    where: { lessonId: { in: [...lessonIds] } },
  });

  return [...new Set(rows.map((row) => row.skillId))];
}

/**
 * What a language chapter closes with, in order: a reading lesson, which every course of the
 * language for the same readers shares by its place in the band, then the chapter's own scene.
 */
export async function saveClosingLessons({
  chapter,
  lessonIds,
  position,
  ...context
}: ClosingContext & {
  chapter: OutlineChapter;
  lessonIds: readonly string[];
  position: number;
}): Promise<string[]> {
  const { language, ownerId, targetLanguage } = context.scope;
  const reading = chapter.lessons.find((lesson) => lesson.reading);
  const scene = chapter.lessons.find((lesson) => lesson.scene);

  const readingKey =
    targetLanguage && !ownerId
      ? getChapterReadingKey({
          language,
          position,
          stage: context.scope.readerStage,
          targetLanguage,
        })
      : null;

  const readingId =
    reading && readingKey
      ? await saveClosingLesson({
          ...context,
          identityKey: readingKey,
          lesson: reading,
          skillIds: [],
        })
      : null;

  const sceneId = scene
    ? await saveClosingLesson({
        ...context,
        identityKey: scopeIdentityKey({ key: getSceneKey(context.chapterId), ownerId }),
        lesson: scene,
        skillIds: await listTaughtSkillIds(lessonIds),
      })
    : null;

  return [readingId, sceneId].filter((id) => id !== null);
}
