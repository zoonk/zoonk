import "server-only";
import { db } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { loadGoalMap } from "../_utils/goal-map";
import { resolveViewGoal } from "../_utils/resolve-view-goal";
import { type ChapterViewResult, buildChapterView } from "./_utils/build-chapter-view";
import { findChapterArea } from "./_utils/chapter-area";
import { releaseChapterLocation } from "./_utils/release-chapter";

async function loadStudiedSkills({ skillIds, userId }: { skillIds: string[]; userId: string }) {
  const rows = await db.query.learnerSkills.findMany({
    columns: { skillId: true },
    where: { reps: { gt: 0 }, skillId: { in: [...skillIds] }, userId },
  });

  return new Set(rows.map((row) => row.skillId));
}

export async function getChapterView({
  chapterId,
  goalId,
}: {
  chapterId: string;
  goalId?: string;
}): Promise<ChapterViewResult> {
  "use cache: private";

  const resolved = await resolveViewGoal(goalId);

  if (resolved.status !== "ready") {
    return resolved;
  }

  const { goal } = resolved;
  const map = isUuid(chapterId) ? await loadGoalMap({ goal }) : null;
  const planned = map ? findChapterArea({ chapterId, map }) : null;

  const area =
    planned ?? (map && (await releaseChapterLocation({ chapterId, goal, saved: map.savedPlan })));

  if (!map || !area) {
    return { status: "notFound" };
  }

  return buildChapterView({
    activeLessonIds: map.activeBlocks.flatMap((block) => block.lessonId ?? []),
    chapterId,
    goal,
    items: map.items,
    loadSkills: async (skillIds) => ({
      skills: area.skills,
      studied: await loadStudiedSkills({ skillIds, userId: goal.userId }),
    }),
    location: { ...area, skillIds: area.skills.map((skill) => skill.skillId) },
    path: map.items,
    plan: map.plan,
    planned: Boolean(planned),
    saved: map.savedPlan,
  });
}
