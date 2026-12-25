import "server-only";
import { isDeepStrictEqual } from "node:util";
import { type CourseLevel, db } from "@zoonk/db";
import { type SupportedLocale, getSupportedLocaleFromLanguage } from "@zoonk/utils/locale";
import { type ContentOwner, getContentOwner } from "../_utils/content-organization";
import { LIBRARY_BANK, type QuestionBank, getQuestionOwner } from "../items/question-bank";
import { createLibraryLesson } from "../lessons/create-library-lesson";
import { QUICK_LESSON_MINUTES, getQuickLessonIdentityKey } from "./quick-lesson-identity";

export type QuickLessonRef = { estimatedMinutes: number; lessonId: string; title: string };

const QUICK_LESSON_TITLES: Readonly<Record<SupportedLocale, string>> = {
  de: "Kurzlektion: {skill}",
  en: "Quick lesson: {skill}",
  es: "Clase rápida: {skill}",
  fr: "Leçon rapide : {skill}",
  it: "Lezione veloce: {skill}",
  ja: "クイックレッスン：{skill}",
  ko: "짧은 레슨: {skill}",
  pl: "Szybka lekcja: {skill}",
  pt: "Aula rápida: {skill}",
  tr: "Hızlı ders: {skill}",
};

type HomeCandidate = Parameters<typeof getContentOwner>[0] & { id: string; level: CourseLevel };

async function loadSkills(skillIds: readonly string[]) {
  return db.query.skills.findMany({
    columns: {
      description: true,
      id: true,
      language: true,
      level: true,
      name: true,
      ownerId: true,
      targetLanguage: true,
      visibility: true,
    },
    where: { id: { in: [...new Set(skillIds)] } },
    with: {
      chapters: {
        columns: {},
        orderBy: { createdAt: "asc" },
        with: {
          chapter: {
            columns: {
              id: true,
              level: true,
              organizationId: true,
              ownerId: true,
              visibility: true,
            },
          },
        },
      },
    },
  });
}

type QuickLessonSkill = Awaited<ReturnType<typeof loadSkills>>[number];

function pickHomeChapter({
  chapters,
  contentOwner,
  ownerId,
}: {
  chapters: readonly HomeCandidate[];
  contentOwner: ContentOwner;
  ownerId: string | null;
}): HomeCandidate | null {
  return (
    chapters.find((chapter) =>
      ownerId
        ? chapter.visibility === "private" && chapter.ownerId === ownerId
        : chapter.ownerId === null && isDeepStrictEqual(getContentOwner(chapter), contentOwner),
    ) ?? null
  );
}

function getQuickLessonTitle({ language, name }: Pick<QuickLessonSkill, "language" | "name">) {
  return QUICK_LESSON_TITLES[getSupportedLocaleFromLanguage(language)].replace("{skill}", name);
}

function getQuickLessonOwner(skill: Pick<QuickLessonSkill, "ownerId" | "visibility">) {
  return skill.visibility === "private" ? skill.ownerId : null;
}

function toQuickLessonRef(lesson: {
  estimatedMinutes: number;
  id: string;
  setAsideAt: Date | null;
  title: string;
}): QuickLessonRef | null {
  return lesson.setAsideAt
    ? null
    : { estimatedMinutes: lesson.estimatedMinutes, lessonId: lesson.id, title: lesson.title };
}

async function ensureQuickLesson(
  skill: QuickLessonSkill,
  contentOwner: ContentOwner,
): Promise<QuickLessonRef | null> {
  const ownerId = getQuickLessonOwner(skill);

  const home = pickHomeChapter({
    chapters: skill.chapters.map((entry) => entry.chapter),
    contentOwner,
    ownerId,
  });

  const { lesson } = await createLibraryLesson({
    canDo: skill.name,
    contentOwner,
    description: skill.description,
    estimatedMinutes: QUICK_LESSON_MINUTES,
    homeChapterId: home?.id ?? null,
    identityKey: getQuickLessonIdentityKey({ contentOwner, ownerId, skillId: skill.id }),
    language: skill.language,
    level: skill.level ?? home?.level ?? "beginner",
    ownerId,
    provenance: {
      generatedAt: new Date(),
      model: "pending",
      promptVersion: "pending",
      runId: "pending",
    },
    skillIds: [skill.id],
    targetLanguage: skill.targetLanguage,
    title: getQuickLessonTitle(skill),
  });

  return toQuickLessonRef(lesson);
}

function toRefMap(entries: readonly (readonly [string, QuickLessonRef | null])[]) {
  return new Map(entries.flatMap(([skillId, ref]) => (ref ? [[skillId, ref] as const] : [])));
}

/** Internal: authorize the plan's skills first; use `findQuickLessons` where creating rows is forbidden. */
export async function ensureQuickLessons({
  bank = LIBRARY_BANK,
  skillIds,
}: {
  bank?: QuestionBank;
  skillIds: readonly string[];
}): Promise<Map<string, QuickLessonRef>> {
  const skills = await loadSkills(skillIds);

  const entries = await Promise.all(
    skills.map(
      async (skill) =>
        [skill.id, await ensureQuickLesson(skill, getQuestionOwner(bank, skill.id))] as const,
    ),
  );

  return toRefMap(entries);
}

/**
 * Internal: authorize the plan's skills first; creates no rows, unlike `ensureQuickLessons`.
 * `standIns` answers what `ensureQuickLessons` would, for a preview of the change that creates
 * them: a skill with no quick lesson yet gets one under the skill's own id, which no lesson has.
 */
export async function findQuickLessons({
  bank = LIBRARY_BANK,
  skillIds,
  standIns = false,
}: {
  bank?: QuestionBank;
  skillIds: readonly string[];
  standIns?: boolean;
}): Promise<Map<string, QuickLessonRef>> {
  const skills = await db.query.skills.findMany({
    columns: { id: true, language: true, name: true, ownerId: true, visibility: true },
    where: { id: { in: [...new Set(skillIds)] } },
  });

  const keys = skills.map((skill) => ({
    identityKey: getQuickLessonIdentityKey({
      contentOwner: getQuestionOwner(bank, skill.id),
      ownerId: getQuickLessonOwner(skill),
      skillId: skill.id,
    }),
    skill,
  }));

  const lessons = await db.query.lessons.findMany({
    columns: {
      estimatedMinutes: true,
      id: true,
      identityKey: true,
      language: true,
      setAsideAt: true,
      title: true,
    },
    where: { identityKey: { in: keys.map((entry) => entry.identityKey) } },
  });

  return toRefMap(
    keys.map(({ identityKey, skill }) => {
      const lesson = lessons.find(
        (candidate) =>
          candidate.identityKey === identityKey && candidate.language === skill.language,
      );

      if (lesson) {
        return [skill.id, toQuickLessonRef(lesson)] as const;
      }

      const standIn = {
        estimatedMinutes: QUICK_LESSON_MINUTES,
        lessonId: skill.id,
        title: getQuickLessonTitle(skill),
      };

      return [skill.id, standIns ? standIn : null] as const;
    }),
  );
}
