import { createHash } from "node:crypto";
import { buildLessonIdentityKey, scopeIdentityKey } from "@zoonk/utils/identity-key";
import { createHomeChapterLessons } from "../lessons/create-library-lesson";
import { createSkill } from "../skills/create-skill";
import {
  type OutlineChapter,
  type OutlineKeys,
  type planOutlineChapter,
} from "./save-outline-chapter";

type OutlineContext = Awaited<ReturnType<typeof planOutlineChapter>>["context"];

const TITLE_HASH_LENGTH = 12;

/** The identity builder drops punctuation, so "Use C++" and "Use C#" keep apart by a hash of their own. */
function toLiteralTitle(title: string): string {
  return `${title} ${createHash("sha256").update(title).digest("hex").slice(0, TITLE_HASH_LENGTH)}`;
}

export async function createKeyedLessons({
  chapter,
  chapterId,
  context,
  keys,
}: {
  chapter: OutlineChapter;
  chapterId: string;
  context: OutlineContext;
  keys: OutlineKeys;
}): Promise<(string | null)[]> {
  const { level, provenance, scope } = context;

  const named = new Map(
    chapter.lessons.flatMap((lesson) =>
      lesson.skills.map((name) => [name, lesson.canDo || lesson.description] as const),
    ),
  );

  const skills = await Promise.all(
    [...named].map(async ([name, description]) => {
      const { skill } = await createSkill({
        audience: scope.audience,
        description,
        example: null,
        identityKey: keys.skill(name),
        language: scope.language,
        level,
        name,
        ownerId: scope.ownerId,
        provenance,
        targetLanguage: scope.targetLanguage,
        teamId: scope.teamId,
      });

      return [name, skill.id] as const;
    }),
  );

  const skillIds = new Map(skills);

  const keyed = chapter.lessons.flatMap((lesson, index) => {
    const ids = lesson.skills.flatMap((name) => skillIds.get(name) ?? []);
    return ids.length > 0 ? [{ ids, index, lesson }] : [];
  });

  const created = await createHomeChapterLessons({
    homeChapterId: chapterId,
    lessons: keyed.map(({ ids, lesson }) => ({
      canDo: lesson.canDo,
      description: lesson.description,
      estimatedMinutes: lesson.estimatedMinutes,
      identityKey: scopeIdentityKey({
        key: buildLessonIdentityKey({
          courseId: context.course.id,
          level,
          skillIds: ids,
          targetLanguage: scope.targetLanguage,
          title: toLiteralTitle(lesson.title),
        }),
        ownerId: scope.ownerId,
      }),
      language: scope.language,
      level,
      provenance,
      skillIds: ids,
      stage: scope.readerStage,
      targetLanguage: scope.targetLanguage,
      title: lesson.title,
    })),
    ownerId: scope.ownerId,
  });

  const byIndex = new Map(
    keyed.map(({ index }, position) => [index, created[position]?.lesson.id]),
  );

  return chapter.lessons.map((_, index) => byIndex.get(index) ?? null);
}
