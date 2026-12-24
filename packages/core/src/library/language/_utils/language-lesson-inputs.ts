import "server-only";
import { type LanguageLessonParams } from "@zoonk/ai/tasks/language/language-lesson";
import { db } from "@zoonk/db";
import { formatLevels } from "../../../language/levels/skill-level-rules";

const MAX_KNOWN_WORDS = 80;

export type LanguageLessonInputs = {
  knownReadings?: { word: string; readingKey: string }[];
  learnerLanguage: string;
  skillId: string | null;
  targetLanguage: string;
  writerInput: Omit<LanguageLessonParams, "analytics" | "model" | "reasoning" | "useFallback">;
};

type LanguageLessonState =
  | { status: "notClaimed" }
  | { status: "notLanguageLesson" }
  | { inputs: LanguageLessonInputs; status: "ready" };

async function findKnownWords({
  chapterId,
  lessonId,
}: {
  chapterId: string | null;
  lessonId: string;
}) {
  if (!chapterId) {
    return [];
  }

  const placement = await db.query.chapterLessons.findFirst({ where: { chapterId, lessonId } });

  const before = placement ? { position: { lt: placement.position } } : {};

  const words = await db.query.lessonWords.findMany({
    limit: MAX_KNOWN_WORDS,
    // oxlint-disable-next-line zoonk/ordered-sort -- A related table's column can't be in a list.
    orderBy: { lesson: { createdAt: "asc" }, position: "asc" },
    where: { lesson: { chapters: { chapterId, ...before } }, lessonId: { ne: lessonId } },
    with: { word: { columns: { readingKey: true, word: true } } },
  });

  return words.map((row) => row.word);
}

async function findLesson(lessonId: string) {
  return db.query.lessons
    .findFirst({
      columns: { spec: false, summary: false },
      where: { id: lessonId },
      with: {
        homeChapter: {
          with: { goalSkills: { columns: {}, with: { skill: { columns: { cefrLevel: true } } } } },
        },
        skills: {
          orderBy: { createdAt: "asc" },
          with: { skill: { columns: { cefrLevel: true } } },
        },
      },
    })
    .then((row) => row ?? null);
}

async function toInputs(
  lesson: NonNullable<Awaited<ReturnType<typeof findLesson>>> & { targetLanguage: string },
): Promise<LanguageLessonInputs> {
  const unit = lesson.homeChapter;
  const knownReadings = await findKnownWords({ chapterId: unit?.id ?? null, lessonId: lesson.id });

  // Finer skills have no level, so a lesson linked only to them takes its unit's plan skills' levels.
  const lessonLevels = lesson.skills.flatMap(({ skill }) => skill.cefrLevel ?? []);

  const levels =
    lessonLevels.length > 0
      ? lessonLevels
      : (unit?.goalSkills ?? []).flatMap(({ skill }) => skill.cefrLevel ?? []);

  return {
    knownReadings,
    learnerLanguage: lesson.language,
    skillId: lesson.skills[0]?.skillId ?? null,
    targetLanguage: lesson.targetLanguage,
    writerInput: {
      knownWords: [...new Set(knownReadings.map((row) => row.word))],
      learnerLanguage: lesson.language,
      lessonCanDo: lesson.canDo,
      lessonDescription: lesson.description,
      lessonTitle: lesson.title,
      level: formatLevels({ band: lesson.level, levels }),
      targetLanguage: lesson.targetLanguage,
      unitCanDos: unit?.objectives ?? [],
      unitTitle: unit?.title ?? lesson.title,
    },
  };
}

/** Internal: the calling workflow must hold the lesson's content claim. */
export async function loadLanguageLessonInputs({
  lessonId,
  workflowRunId,
}: {
  lessonId: string;
  workflowRunId: string;
}): Promise<LanguageLessonState> {
  const lesson = await findLesson(lessonId);

  if (lesson?.contentStatus !== "running" || lesson.contentRunId !== workflowRunId) {
    return { status: "notClaimed" };
  }

  if (!lesson.targetLanguage) {
    return { status: "notLanguageLesson" };
  }

  return {
    inputs: await toInputs({ ...lesson, targetLanguage: lesson.targetLanguage }),
    status: "ready",
  };
}

/** What the writer was given for a written language lesson, or null for any other lesson. */
export async function readLanguageLessonInputs(
  lessonId: string,
): Promise<LanguageLessonInputs | null> {
  const lesson = await findLesson(lessonId);

  return lesson?.targetLanguage
    ? toInputs({ ...lesson, targetLanguage: lesson.targetLanguage })
    : null;
}
