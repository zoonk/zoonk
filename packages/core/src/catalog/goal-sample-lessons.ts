import "server-only";
import { type Goal } from "@zoonk/db";
import { getOwnedGoal } from "../learner/get-owned-goal";
import { goalOpeningSkillSchema } from "../library/curriculum/opening-graph";
import { type SampleLesson } from "./sample-lesson-contract";
import { listSampleLessons } from "./sample-lessons";

type GoalSampleLessonsResult =
  | { lessons: SampleLesson[]; status: "ready" }
  | { status: "notFound" | "unauthorized" };

/**
 * A goal's own course is already being written for it: the course its plan follows, the one its
 * lesson 1 opens (known before the plan names the other), and for a language any course in it.
 */
function isOwnCourse(goal: Goal, { course }: SampleLesson): boolean {
  const opening = goalOpeningSkillSchema.safeParse(goal.openingSkill).data;

  return (
    course.id === goal.primaryCourseId ||
    course.id === opening?.course.id ||
    (course.targetLanguage !== null && course.targetLanguage === goal.targetLanguage)
  );
}

/** The lessons to try while the signed-in learner waits on one of their goals. */
export async function listGoalSampleLessons({
  goalId,
  language,
}: {
  goalId: string;
  language: string;
}): Promise<GoalSampleLessonsResult> {
  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const lessons = await listSampleLessons({ language });

  return { lessons: lessons.filter((item) => !isOwnCourse(owned.goal, item)), status: "ready" };
}
