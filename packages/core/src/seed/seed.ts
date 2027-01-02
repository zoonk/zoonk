import "server-only";
import { db, matching, tables } from "@zoonk/db";
import { type SeededPast, type SeededToday, writeSeed, writeSeedPersonaCopy } from "@zoonk/db/seed";
import { seedSchools } from "../schools/seed/seed-schools";
import { seedTeams } from "../teams/seed/seed-teams";
import { buildSeededPast } from "./build-seeded-past";
import { buildSeededToday } from "./build-seeded-today";
import { createSeededOnboardingGoal } from "./create-seeded-onboarding-goal";
import { createSeededUnwrittenLesson } from "./create-seeded-unwritten-lesson";
import { openSeededMockStop } from "./open-seeded-mock-stop";
import { pathSeededGoal, saveSeededPath } from "./plan-seeded-goal";
import { type ScenarioState, findSeededCallResult, writeScenarioState } from "./scenario-states";
import { findUnheldMockItems } from "./unheld-mock-items";
import { writeForeignExamPlan } from "./write-foreign-exam-plan";

/** Seed tooling only: the persona scripts read them. @internal */
export { SCENARIO_STATES, type ScenarioState } from "./scenario-states";

const MOCK_STATES = ["mock-ready", "mock-in-progress", "mock-answered"] as const;

type MockState = (typeof MOCK_STATES)[number];

function isMockState(state: ScenarioState | undefined): state is MockState {
  return MOCK_STATES.some((known) => known === state);
}

type SeededCopy = {
  email: string;
  goalId: string;
  opening?: {
    id: string;
    kind: "call-result" | "lesson-writing" | "mock-answered" | "mock-in-progress" | "plan-building";
  };
  userId: string;
};

type GoalState = Exclude<ScenarioState, MockState | "lesson-writing">;

async function applyGoalState({
  copy,
  state,
}: {
  copy: SeededCopy;
  state: GoalState | undefined;
}): Promise<SeededCopy> {
  if (state === "onboarding-level" || state === "plan-building") {
    const goalId = await createSeededOnboardingGoal({ sourceId: copy.goalId, state });
    const opening = state === "plan-building" ? { id: goalId, kind: state } : undefined;
    return { ...copy, goalId, opening };
  }

  if (state === "call-result") {
    return { ...copy, opening: { id: await findSeededCallResult(copy.goalId), kind: state } };
  }

  if (state === "foreign-exam") {
    await writeForeignExamPlan(copy);
    return copy;
  }

  if (state) {
    await writeScenarioState({ goalId: copy.goalId, state, userId: copy.userId });
  }

  return copy;
}

async function pathSeededLearner({
  goalId,
  now,
  past,
  state,
  today,
  userId,
}: {
  goalId: string;
  now: Date;
  past: SeededPast;
  state?: ScenarioState;
  today: SeededToday | null;
  userId: string;
}): Promise<SeededCopy["opening"]> {
  await pathSeededGoal({ goalId, now });
  await buildSeededPast({ goalId, past });

  if (today && state !== "lesson-writing" && !isMockState(state)) {
    await buildSeededToday({ goalId, today });
  }

  await saveSeededPath({ goalId, now });

  if (isMockState(state)) {
    return openSeededMockStop({ copy: { goalId, userId }, now, state });
  }

  if (state === "lesson-writing") {
    return { id: await createSeededUnwrittenLesson({ goalId, pathNow: now, userId }), kind: state };
  }

  return undefined;
}

/** Seed tooling only; safe to run on an existing database. @internal */
export async function seedPath() {
  const { learners, now } = await writeSeed(db);

  // The last seed's mocks are gone, so their questions go too. Ones not retired by then are a copy's.
  await db
    .delete(tables.items)
    .where(matching.items({ ...(await findUnheldMockItems()), retiredAt: { lt: now } }));

  await Object.values(learners).reduce<Promise<void>>(
    (previous, { goalId, past, today, userId }) =>
      previous.then(async () => {
        await pathSeededLearner({ goalId, now, past, today, userId });
      }),
    Promise.resolve(),
  );

  await seedTeams(now);
  await seedSchools();
  return { learners };
}

/**
 * A goal still in onboarding, at its level check or its plan's reveal, has studied nothing yet, so
 * its copy is on its plan's first day.
 */
function onFirstDayFor(
  state: ScenarioState | undefined,
  options: Omit<Parameters<typeof writeSeedPersonaCopy>[1], "studiedToday">,
) {
  if (state !== "reveal" && state !== "placement") {
    return options;
  }

  if ((options.day ?? 1) !== 1 || options.awayDays !== undefined) {
    throw new Error(`A goal at its ${state} has studied nothing yet, so it's on day 1.`);
  }

  return { ...options, day: 1 };
}

/** A persona's copy on a path, in a named state when one is asked. Run seed first: copies reference its shared Library content. @internal */
export async function seedPathPersonaCopy({
  state,
  ...options
}: Omit<Parameters<typeof writeSeedPersonaCopy>[1], "studiedToday"> & {
  state?: ScenarioState;
}): Promise<SeededCopy> {
  const { now, past, today, ...copy } = await writeSeedPersonaCopy(
    db,
    onFirstDayFor(state, options),
  );

  const opening = await pathSeededLearner({ ...copy, now, past, state, today });

  if (isMockState(state) || state === "lesson-writing") {
    return { ...copy, opening };
  }

  return applyGoalState({ copy, state });
}
