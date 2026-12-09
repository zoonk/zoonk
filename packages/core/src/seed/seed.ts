import "server-only";
import { prisma } from "@zoonk/db";
import {
  type SeededPast,
  type SeededToday,
  writeSeed,
  writeSeedPersonaCopy,
} from "@zoonk/db/prisma/seed";
import { MIN_DAILY_MINUTES } from "../plans/daily-minutes";
import { buildSeededDay } from "./build-seeded-day";
import { buildSeededPast } from "./build-seeded-past";
import { buildSeededPastMissions } from "./build-seeded-past-missions";
import { buildSeededSets } from "./build-seeded-sets";
import { createSeededOnboardingGoal } from "./create-seeded-onboarding-goal";
import { createSeededUnwrittenLesson } from "./create-seeded-unwritten-lesson";
import { openSeededMockStop } from "./open-seeded-mock-stop";
import { pathSeededGoal, planSeededGoal } from "./plan-seeded-goal";
import { type ScenarioState, findSeededCallResult, writeScenarioState } from "./scenario-states";
import {
  answerSeededMock,
  scheduleSeededMock,
  startSeededMock,
  writeSeededMockPaper,
} from "./start-seeded-mock";
import { writeForeignExamPlan } from "./write-foreign-exam-plan";

/** Seed tooling only: the persona scripts read them. @internal */
export { SCENARIO_STATES, type ScenarioState } from "./scenario-states";

async function planSeededLearner({
  finishToday = false,
  goalId,
  mockToday = false,
  now,
  past,
  today,
  todayMinutes,
}: {
  finishToday?: boolean;
  goalId: string;
  mockToday?: boolean;
  now: Date;
  past: SeededPast;
  today: SeededToday | null;
  todayMinutes?: number;
}): Promise<void> {
  await planSeededGoal({ goalId, now, todayMinutes });
  await buildSeededPast({ goalId, past });
  await buildSeededPastMissions(goalId);

  if (today && mockToday) {
    await scheduleSeededMock({ goalId, localDate: today.localDate });
  }

  if (today) {
    await buildSeededDay({ finishToday, goalId, today });
  }
}

/** Seed tooling only; safe to run on an existing database. @internal */
export async function seed() {
  const { learners, now } = await writeSeed(prisma);

  // CPU-bound planning on one thread can starve concurrent Prisma transactions, so seed learners sequentially.
  await Object.values(learners).reduce<Promise<void>>(
    (previous, { goalId, past, today }) =>
      previous.then(() => planSeededLearner({ goalId, now, past, today })),
    Promise.resolve(),
  );

  return { learners };
}

function scenarioMinutes(state: ScenarioState | undefined): number | undefined {
  if (state === "rest-day") {
    return 0;
  }

  return state === "day-done" ? MIN_DAILY_MINUTES : undefined;
}

const MOCK_STATES = ["mock-ready", "mock-in-progress", "mock-answered"] as const;

type MockState = (typeof MOCK_STATES)[number];

function isMockState(state: ScenarioState | undefined): state is MockState {
  return MOCK_STATES.some((known) => known === state);
}

async function openSeededMock({
  copy,
  state,
}: {
  copy: { goalId: string; userId: string };
  state: MockState;
}) {
  if (state === "mock-ready") {
    return { id: await writeSeededMockPaper(copy), kind: state };
  }

  const id = await startSeededMock(copy);

  if (state === "mock-answered") {
    await answerSeededMock({ blockId: id, userId: copy.userId });
  }

  return { id, kind: state };
}

function scenarioStudiedToday(state: ScenarioState | undefined): "all" | "none" | undefined {
  if (state === "day-done") {
    return "all";
  }

  return isMockState(state) ? "none" : undefined;
}

type SeededCopy = {
  email: string;
  goalId: string;
  opening?: { id: string; kind: "call-result" | "lesson-writing" | "plan-building" | MockState };
  userId: string;
};

/** Run seed first: copies reference its shared Library content. @internal */
export async function seedPersonaCopy({
  state,
  ...options
}: Omit<Parameters<typeof writeSeedPersonaCopy>[1], "studiedToday"> & {
  state?: ScenarioState;
}): Promise<SeededCopy> {
  const finishToday = state === "day-done";
  const restToday = state === "rest-day";
  const mockToday = isMockState(state);

  if ((finishToday || restToday) && options.persona === "explain") {
    throw new Error(`--state ${state} needs a persona with a study plan. Try Pedro or Lucas.`);
  }

  if (restToday && options.day === 1) {
    throw new Error("--state rest-day requires a day after the plan starts. Use --day 2 or later.");
  }

  const { now, past, today, ...copy } = await writeSeedPersonaCopy(prisma, {
    ...options,
    studiedToday: scenarioStudiedToday(state),
  });

  await planSeededLearner({
    finishToday,
    goalId: copy.goalId,
    mockToday,
    now,
    past,
    today: restToday ? null : today,
    todayMinutes: scenarioMinutes(state),
  });

  if (isMockState(state)) {
    return { ...copy, opening: await openSeededMock({ copy, state }) };
  }

  if (state === "lesson-writing") {
    const id = await createSeededUnwrittenLesson(copy);
    return { ...copy, opening: { id, kind: state } };
  }

  return applyGoalState({ copy, state });
}

type GoalState = Exclude<ScenarioState, MockState | "lesson-writing">;

/** The states that change the goal or the learner and no day or set. */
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

  if (state && state !== "day-done" && state !== "rest-day") {
    await writeScenarioState({ goalId: copy.goalId, state, userId: copy.userId });
  }

  return copy;
}

/** A learner on a path: its lessons in order, its history as sets, and today's record by its open set. */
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

  // The lesson nobody has written takes its place on the path before the set that holds it opens.
  const unwritten =
    state === "lesson-writing" ? await createSeededUnwrittenLesson({ goalId, userId }) : null;

  await buildSeededSets({ goalId, mockNext: isMockState(state), now, past, today });

  if (isMockState(state)) {
    return openSeededMockStop({ copy: { goalId, userId }, now, state });
  }

  return unwritten ? { id: unwritten, kind: "lesson-writing" } : undefined;
}

export async function seedPath() {
  const { learners, now } = await writeSeed(prisma);

  await Object.values(learners).reduce<Promise<void>>(
    (previous, { goalId, past, today, userId }) =>
      previous.then(async () => {
        await pathSeededLearner({ goalId, now, past, today, userId });
      }),
    Promise.resolve(),
  );

  return { learners };
}

/**
 * A persona's copy on a path, in a named state when one is asked. A path has no day to finish or
 * to rest on, so those two states belong to copies laid out on days.
 */
export async function seedPathPersonaCopy({
  state,
  ...options
}: Omit<Parameters<typeof writeSeedPersonaCopy>[1], "studiedToday"> & {
  state?: Exclude<ScenarioState, "day-done" | "rest-day">;
}): Promise<SeededCopy> {
  const { now, past, today, ...copy } = await writeSeedPersonaCopy(prisma, options);
  const opening = await pathSeededLearner({ ...copy, now, past, state, today });

  if (isMockState(state) || state === "lesson-writing") {
    return { ...copy, opening };
  }

  return applyGoalState({ copy, state });
}
