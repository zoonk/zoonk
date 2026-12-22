import "server-only";
import { prisma } from "@zoonk/db";
import { type MistakeRule } from "../language/patterns/pattern-contract";
import { libraryRowsVisibleTo } from "../library/_utils/library-visibility";
import { readLessonMapSentences } from "../library/lessons/lesson-map";
import { SECOND_TAKE_KEY_WHERE } from "../library/second-takes/second-take-identity";
import { type DrillLesson, type DrillView, type MistakeDrill } from "./mistake-drills";
import { type MistakeReplay } from "./mistake-replay";

/** Returns only lessons visible to this learner. */
export async function findTeachingLessonIds({
  skillIds,
  userId,
}: {
  skillIds: readonly string[];
  userId: string;
}): Promise<Map<string, string>> {
  const rows = await prisma.lessonSkill.findMany({
    orderBy: { createdAt: "asc" },
    select: { lessonId: true, skillId: true },
    where: {
      lesson: { ...libraryRowsVisibleTo(userId), NOT: SECOND_TAKE_KEY_WHERE },
      skillId: { in: [...skillIds] },
    },
  });

  return new Map(
    rows
      .filter((row, index) => rows.findIndex((other) => other.skillId === row.skillId) === index)
      .map((row) => [row.skillId, row.lessonId]),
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
