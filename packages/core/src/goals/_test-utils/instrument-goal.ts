import { db } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { mockSession } from "../../_test-utils/mock-session";
import { type InstrumentId } from "../../library/instruments/play-contract";
import { createPathGoals } from "../create-goals";
import { prepareCourseGoalPlan } from "../prepare-course-goal-plan";

export function instrumentDraft(instrument: InstrumentId, language = "en") {
  return {
    instrument,
    kind: "learn" as const,
    language,
    prompt: `I want to play the ${instrument}`,
    title: instrument,
  };
}

/** A learner whose goal is to play an instrument, with its plan built as the goal's run builds it. */
export async function startInstrumentGoal({
  instrument = "guitar",
  language,
}: { instrument?: InstrumentId; language?: string } = {}) {
  const user = await userFixture();
  mockSession(user.id);

  const created = await createPathGoals({
    goals: [instrumentDraft(instrument, language)],
    timeZone: "UTC",
  });

  const goal = created.status === "created" ? created.goals[0] : null;

  if (!goal || created.status !== "created") {
    throw new Error(`The instrument goal wasn't created: ${created.status}`);
  }

  await prepareCourseGoalPlan({ goalId: goal.id });
  return { firstLesson: created.firstLesson, goal, user };
}

export async function listPathLessons(goalId: string) {
  return db.query.planItems.findMany({
    columns: {
      chapterId: true,
      facts: true,
      id: true,
      kind: true,
      lessonId: true,
      stageId: true,
      status: true,
      titleSnapshot: true,
    },
    orderBy: { position: "asc" },
    where: { plan: { goalId } },
  });
}
