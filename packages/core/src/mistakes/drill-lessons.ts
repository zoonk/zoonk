import "server-only";
import { prisma } from "@zoonk/db";
import { type MistakeRule } from "../language/patterns/pattern-contract";
import {
  LESSON_ORGANIZATION_SELECT,
  getContentOrganizationId,
} from "../library/_utils/content-organization";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { readLessonMapSentences } from "../library/lessons/lesson-map";
import { SECOND_TAKE_KEY_WHERE } from "../library/second-takes/second-take-identity";
import { getMistakeOwner, loadMistakeOwners } from "./_utils/mistake-owners";
import { type DrillLesson, type DrillView, type MistakeDrill } from "./mistake-drills";
import { type MistakeReplay } from "./mistake-replay";

/** The lesson that teaches each mistake's skill, by mistake; only ones visible to this learner. */
export async function findTeachingLessonIds({
  mistakes,
  userId,
}: {
  mistakes: readonly { id: string; skillId: string | null }[];
  userId: string;
}): Promise<Map<string, string>> {
  const skillIds = [...new Set(mistakes.flatMap(({ skillId }) => skillId ?? []))];

  const [rows, owners] = await Promise.all([
    prisma.lessonSkill.findMany({
      orderBy: { createdAt: "asc" },
      select: { lesson: { select: LESSON_ORGANIZATION_SELECT }, lessonId: true, skillId: true },
      where: {
        lesson: { ...libraryRowsVisibleTo(userId), NOT: SECOND_TAKE_KEY_WHERE, stage: null },
        skillId: { in: skillIds },
      },
    }),
    loadMistakeOwners({ mistakeIds: mistakes.map(({ id }) => id), userId }),
  ]);

  return new Map(
    mistakes.flatMap(({ id, skillId }) => {
      const { organizationId } = getMistakeOwner(owners, id);

      const row = rows.find(
        (candidate) =>
          candidate.skillId === skillId &&
          getContentOrganizationId(candidate.lesson) === organizationId,
      );

      return row ? [[id, row.lessonId] as const] : [];
    }),
  );
}

export async function loadDrillLessons(
  lessonIds: readonly (string | null)[],
): Promise<Map<string, DrillLesson>> {
  const ids = [...new Set(lessonIds.filter((id) => id !== null))];

  if (ids.length === 0) {
    return new Map();
  }

  const lessons = await prisma.lesson.findMany({
    select: { id: true, summary: true, title: true },
    where: { id: { in: ids } },
  });

  return new Map(
    lessons.map((lesson) => [
      lesson.id,
      { id: lesson.id, ideas: readLessonMapSentences(lesson.summary), title: lesson.title },
    ]),
  );
}

/** Missing teaching lessons leave a question-only drill. */
export function toDrillView({
  drill,
  lessons,
}: {
  drill: Pick<MistakeDrill, "kind" | "lessonId">;
  lessons: ReadonlyMap<string, DrillLesson>;
}): DrillView {
  return {
    kind: drill.kind,
    lesson: drill.lessonId ? (lessons.get(drill.lessonId) ?? null) : null,
  };
}

/** A rule several mistakes share is what's missing, more than what the lesson of one of them says. */
export function toRuleDrill({
  drill,
  replay,
  rule,
}: {
  drill: DrillView;
  replay: MistakeReplay;
  rule: MistakeRule;
}): DrillView {
  const lessonId =
    drill.lesson?.id ?? (replay.kind === "lesson" ? replay.lesson.lessonId : undefined);

  return lessonId
    ? {
        kind: "reteach",
        lesson: {
          id: lessonId,
          ideas: [rule.rule],
          rule: { contrast: rule.contrast, id: rule.id },
          title: rule.title,
        },
      }
    : drill;
}
