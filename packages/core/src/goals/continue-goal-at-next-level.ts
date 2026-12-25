import "server-only";
import { randomUUID } from "node:crypto";
import { type CourseLevel, type Goal, db, foundRow, matching, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getGoalsCacheTag, getLearningProfileCacheTag } from "../cache/tags";
import { findOwnedGoal } from "../learner/_utils/owned-goal";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { loadPathItems } from "../plans/path/path-items";
import { isPathFinished } from "../plans/path/path-stages";
import { insertGoalWithPlan } from "./_utils/create-goal-records";
import { findActiveGoalId, loadGoalViews } from "./_utils/goal-view";
import { setActiveGoal } from "./_utils/set-active-goal";
import { trackGoalReached } from "./_utils/track-goal-reached";
import { readCourseStart } from "./course-start-details";
import { readBreadth } from "./goal-breadth";
import { type GoalView } from "./goal-contract";
import { getNextLevelOffer } from "./next-level-offer";

export type NextLevelResult =
  | { goal: GoalView; status: "created" | "existing" }
  | { status: "noNextLevel" | "notFinished" | "notFound" | "unauthorized" };

type NextGoal = { completed: boolean; id: string; status: "created" | "existing" };

const OWN_LEVEL_BEFORE: Record<CourseLevel, string> = {
  advanced: "advanced",
  beginner: "basic",
  intermediate: "intermediate",
  overview: "none",
};

const ONBOARDING_FIELDS = new Set(["answered", "onboardingId", "onboardingPlace"]);

function buildNextDetails({ goal, level }: { goal: Goal; level: CourseLevel }) {
  const details = isJsonObject(goal.details) ? goal.details : {};
  const kept = Object.entries(details).filter(([key]) => !ONBOARDING_FIELDS.has(key));

  return {
    ...Object.fromEntries(kept),
    courseLevel: level,
    level: OWN_LEVEL_BEFORE[level],
    purpose: details.purpose === "overview" ? "deep" : (details.purpose ?? "deep"),
  };
}

/** Accepting again, at once or later, opens the goal the first accept created; only `created` owes its content. */
export async function continueGoalAtNextLevel(goalId: string): Promise<NextLevelResult> {
  const owned = await findOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const { goal, userId } = owned;

  const plan = { goal, items: (await loadPathItems({ goalId })) ?? [] };

  if (!isPathFinished(plan.items)) {
    return { status: "notFinished" };
  }

  const offer = await getNextLevelOffer(plan);
  const courseId = goal.primaryCourseId;

  if (offer?.kind !== "level" || !courseId) {
    return { status: "noNextLevel" };
  }

  const nextId = randomUUID();

  const { completed, id, status } = await writeLearnerChange<NextGoal>(
    { planInputs: true, userId },
    async (tx) => {
      const started = await tx.query.goals.findFirst({
        columns: { id: true, status: true },
        where: { replacesGoalId: goal.id },
      });

      if (started) {
        const opened =
          started.status === "active" &&
          (await setActiveGoal(tx, {
            activeGoalId: started.id,
            organizationId: goal.organizationId,
            userId,
          }));

        const result: NextGoal = { completed: false, id: started.id, status: "existing" };
        return opened ? result : unchanged(result);
      }

      const { rowCount } = await tx
        .update(tables.goals)
        .set({ status: "completed" })
        .where(matching.goals({ id: goal.id, status: { ne: "completed" } }));

      const count = rowCount ?? 0;

      const details = isJsonObject(goal.details) ? goal.details : {};
      const savedStart = readCourseStart(details);
      const start = savedStart ?? (goal.sourceCourseId ? { chapterId: null } : null);

      const course = foundRow(
        await tx.query.courses.findFirst({
          columns: { audience: true, country: true, title: true },
          where: { id: courseId },
        }),
      );

      // A bounded goal's next level is the same ask one band deeper, so it keeps the ask's name.
      const breadth = start ? undefined : readBreadth(details.breadth);

      const named =
        breadth === "bounded" ? goal : { displayName: course.title, title: course.title };

      await insertGoalWithPlan(tx, {
        ...(start && {
          courseStart: {
            audience: course.audience,
            country: course.country,
            courseId,
            details: start,
            sourceCourseId: goal.sourceCourseId ?? undefined,
          },
        }),
        draft: {
          details: buildNextDetails({ goal, level: offer.level }),
          displayName: named.displayName,
          kind: "learn",
          language: goal.language,
          primaryCourseId: courseId,
          prompt: goal.prompt,
          title: named.title,
        },
        id: nextId,
        input: { timeZone: goal.timezone ?? undefined },
        keptReading: { breadth, subjectIsDiscipline: goal.subjectIsDiscipline },
        organizationId: goal.organizationId,
        planShown: true,
        replacesGoal: goal,
        testedLanguage: null,
        userId,
      });

      await setActiveGoal(tx, {
        activeGoalId: nextId,
        organizationId: goal.organizationId,
        userId,
      });

      return { completed: count > 0, id: nextId, status: "created" };
    },
  );

  if (completed) {
    trackGoalReached(goal);
  }

  revalidateCacheTags([getGoalsCacheTag(userId), getLearningProfileCacheTag(userId)]);

  const [next, activeGoalId] = await Promise.all([
    db.query.goals.findFirst({ where: { id } }).then(foundRow),
    findActiveGoalId(userId, undefined, db, goal.organizationId),
  ]);

  const [view] = await loadGoalViews({ activeGoalId, goals: [next] });

  return view ? { goal: view, status } : { status: "notFound" };
}
