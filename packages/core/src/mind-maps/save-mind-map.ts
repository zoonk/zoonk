import "server-only";
import { type Goal, db, matching, tables } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getSavedMindMapsCacheTag } from "../cache/tags";
import { getLearnerScope } from "../learner/_utils/learner-scope";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { findCountedGoals } from "../lesson-player/_utils/lesson-runs";
import { grantGlasses } from "../milestones/grant-glasses";
import { loadMindMapChapters } from "./_utils/load-mind-map-chapters";
import { getMindMapStatus } from "./_utils/mind-map-view";
import { loadScopeLessonMaps } from "./_utils/scope-lesson-maps";
import { type SaveMindMapInput } from "./mind-map-contract";

export type SaveMindMapResult =
  | { saved: boolean; status: "ready" }
  | { status: "notFound" | "unauthorized" };

type SaveTarget = { status: "ready"; title: string } | { status: "notFound" };

async function findChapterTarget({
  chapterId,
  goal,
}: {
  chapterId: string;
  goal: Goal;
}): Promise<SaveTarget> {
  const [facts] = await loadMindMapChapters({ chapterIds: [chapterId], goal });

  if (!facts) {
    return { status: "notFound" };
  }

  const status = getMindMapStatus(facts);

  return status === "ready" ? { status, title: facts.title } : { status: "notFound" };
}

async function findLessonTarget({
  goal,
  lessonId,
}: {
  goal: Goal;
  lessonId: string;
}): Promise<SaveTarget> {
  const placements = await db.query.chapterLessons.findMany({
    columns: { chapterId: true },
    where: { lessonId },
  });

  const chapters = await loadMindMapChapters({
    chapterIds: placements.map((placement) => placement.chapterId),
    goal,
  });

  const lessonMaps = await loadScopeLessonMaps({
    chapters: chapters.filter((chapter) => chapter.canHaveMap),
    userId: goal.userId,
  });

  const open = [...lessonMaps.values()].flat().find((map) => map.lessonId === lessonId);

  if (open) {
    return { status: "ready", title: open.title };
  }

  return { status: "notFound" };
}

/**
 * Saves a map to study again, or removes it: the learner's desired state, so a repeat changes
 * nothing. Saving needs a map the learner can open in this goal's scope now; removing needs only
 * their own save, wherever it came from. A save grants no access.
 */
export async function saveMindMap({
  goalId,
  kind,
  saved,
  targetId,
}: SaveMindMapInput & { goalId: string }): Promise<SaveMindMapResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  if (!isUuid(targetId)) {
    return { status: "notFound" };
  }

  const { goal, userId } = owned;

  const learner = await getLearnerScope();
  const goalIds = await findCountedGoals(db, { ...learner, userId });

  if (!saved) {
    await db
      .delete(tables.savedMindMaps)
      .where(
        matching.savedMindMaps({
          ...(goalIds && { goalId: { in: goalIds } }),
          kind,
          targetId,
          userId,
        }),
      );

    revalidateCacheTags([getSavedMindMapsCacheTag(userId)]);
    return { saved: false, status: "ready" };
  }

  const target =
    kind === "chapter"
      ? await findChapterTarget({ chapterId: targetId, goal })
      : await findLessonTarget({ goal, lessonId: targetId });

  if (target.status !== "ready") {
    return { status: target.status };
  }

  await db.transaction(async (tx) => {
    await tx
      .insert(tables.savedMindMaps)
      .values([{ goalId: goal.id, kind, targetId, title: target.title, userId }])
      .onConflictDoNothing();

    // A map is saved once per person, so saving it on a company's site brings a save made elsewhere there.
    if (goalIds) {
      await tx
        .update(tables.savedMindMaps)
        .set({ goalId: goal.id })
        .where(matching.savedMindMaps({ goalId: { notIn: [...goalIds] }, kind, targetId, userId }));
    }

    await grantGlasses(tx, { glasses: "hexagon", userId });
  });

  revalidateCacheTags([getSavedMindMapsCacheTag(userId)]);
  return { saved: true, status: "ready" };
}
