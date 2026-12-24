import "server-only";
import { type LanguageLessonParams } from "@zoonk/ai/tasks/language/language-lesson";
import { and, listOf, prisma, related } from "@zoonk/db";
import { formatLevels } from "../../../language/levels/skill-level-rules";
import { LESSON_COLUMNS } from "../../lessons/lesson-columns";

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

  const placement = await prisma.orm.public.ChapterLesson.where({ chapterId, lessonId }).first();

  const words = await prisma.orm.public.LessonWord.where((link) =>
    and(
      link.lesson.some((lesson) =>
        lesson.chapters.some((placed) =>
          and(
            placed.chapterId.eq(chapterId),
            ...(placement ? [placed.position.lt(placement.position)] : []),
          ),
        ),
      ),
      link.lessonId.neq(lessonId),
    ),
  )
    .orderBy([(row) => row.lesson.createdAt.asc(), (row) => row.position.asc()])
    .limit(MAX_KNOWN_WORDS)
    .include("word", (word) => word.select("readingKey", "word"))
    .all();

  return words.map((row) => related(row.word));
}

async function findLesson(lessonId: string) {
  return prisma.orm.public.Lesson.where({ id: lessonId })
    .select(...LESSON_COLUMNS)
    .include("homeChapter", (chapter) =>
      chapter.include("goalSkills", (tags) =>
        tags.select("skillId").include("skill", (skill) => skill.select("cefrLevel")),
      ),
    )
    .include("skills", (tags) =>
      tags
        .orderBy((tag) => tag.createdAt.asc())
        .include("skill", (skill) => skill.select("cefrLevel")),
    )
    .first();
}

async function toInputs(
  lesson: NonNullable<Awaited<ReturnType<typeof findLesson>>> & { targetLanguage: string },
): Promise<LanguageLessonInputs> {
  const unit = lesson.homeChapter;
  const knownReadings = await findKnownWords({ chapterId: unit?.id ?? null, lessonId: lesson.id });

  // Finer skills have no level, so a lesson linked only to them takes its unit's plan skills' levels.
  const lessonLevels = lesson.skills.flatMap(({ skill }) => related(skill).cefrLevel ?? []);

  const levels =
    lessonLevels.length > 0
      ? lessonLevels
      : (unit?.goalSkills ?? []).flatMap(({ skill }) => related(skill).cefrLevel ?? []);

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
      unitCanDos: listOf(unit?.objectives ?? null),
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
