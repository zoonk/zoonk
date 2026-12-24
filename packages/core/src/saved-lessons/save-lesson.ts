import "server-only";
import { type Goal, and, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getSavedLessonsCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { findStartableLesson } from "../lesson-player/_utils/lesson-rows";
import { findCountedGoals } from "../lesson-player/_utils/lesson-runs";
import { settleActivityOnboardingMissions } from "../onboarding-missions/activity-onboarding-missions";
import { type OnboardingMissionsView } from "../onboarding-missions/onboarding-missions-contract";
import { loadOnboardingMissionsView } from "../onboarding-missions/onboarding-missions-view";
import { type SaveLessonInput } from "./contract";

/** A lesson is saved once per person, so saving it with a company brings a save made elsewhere there. */
async function saveOnce({
  goal,
  lesson,
  userId,
}: {
  goal: Goal;
  lesson: { id: string; title: string };
  userId: string;
}) {
  const count = await prisma.orm.public.SavedLesson.createAndCount(
    [{ goalId: goal.id, lessonId: lesson.id, title: lesson.title, userId }],
    { onConflict: "skip" },
  );

  const goalIds = await findCountedGoals(prisma, goal);

  if (count === 0 && goalIds) {
    await prisma.orm.public.SavedLesson.where((row) =>
      and(row.goalId.notIn(goalIds), row.lessonId.eq(lesson.id), row.userId.eq(userId)),
    ).updateAndCount({ goalId: goal.id });
  }
}

export type SaveLessonResult =
  | { onboardingMissions: OnboardingMissionsView | null; saved: boolean; status: "ready" }
  | { status: "notFound" | "unauthorized" };

export async function saveLesson({
  goalId,
  lessonId,
  saved,
}: SaveLessonInput & { goalId: string }): Promise<SaveLessonResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  if (!isUuid(lessonId)) {
    return { status: "notFound" };
  }

  const { userId } = owned;

  if (!saved) {
    const goalIds = await findCountedGoals(prisma, owned.goal);

    await prisma.orm.public.SavedLesson.where({ lessonId, userId })
      .with((rows) => goalIds && rows.where((row) => row.goalId.in(goalIds)))
      .deleteAndCount();

    revalidateCacheTags([getSavedLessonsCacheTag(userId)]);

    return {
      onboardingMissions: await loadOnboardingMissionsView({ goalId, userId }),
      saved: false,
      status: "ready",
    };
  }

  const lesson = await findStartableLesson({ lessonId, userId });

  if (!lesson) {
    return { status: "notFound" };
  }

  await saveOnce({ goal: owned.goal, lesson, userId });

  revalidateCacheTags([getSavedLessonsCacheTag(userId)]);

  return {
    onboardingMissions: await settleActivityOnboardingMissions({ goalId, userId }),
    saved: true,
    status: "ready",
  };
}
