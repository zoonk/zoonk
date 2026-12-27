import "server-only";
import { type Goal, type TransactionClient, db, desc } from "@zoonk/db";
import { openVisibleMistakeWhere } from "../mistakes/_utils/visible-mistake";
import {
  getNextProfileQuestion,
  loadProfileQuestionState,
} from "../profile/questions/_utils/profile-question-state";
import { type GoalAgenda } from "../stops/goal-next-contract";
import { countGuideQuestions } from "../view-models/onboarding/_utils/onboarding-guide";
import { readPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { loadMissingSteps } from "./_utils/missing-steps";
import { type MissionState, toMissionStates } from "./_utils/mission-states";
import {
  type TargetFacts,
  type TargetGoal,
  getMissionGoalKind,
  toStepTarget,
} from "./_utils/step-targets";
import { type OnboardingMissionKey } from "./catalog";
import { type OnboardingMissionsView } from "./onboarding-missions-contract";

type ViewInput = {
  client?: TransactionClient;
  /** The goal the learner is on, whose stops lead the path steps. */
  goalId?: string | null;
  /** Missions the request's write finished. */
  finished?: readonly OnboardingMissionKey[];
  stops?: GoalAgenda | null;
  userId: string;
};

/** Only for replies that play a celebration. Today and plan reveals need the whole view. */
export function loadFinishedOnboardingMissions(
  input: ViewInput & { finished: readonly OnboardingMissionKey[] },
) {
  return input.finished.length > 0 ? loadOnboardingMissionsView(input) : null;
}

/** The optional questions the goal's tailored setup would still ask, After-reveal included. */
async function hasSetupQuestionsLeft({ goal, userId }: { goal: Goal; userId: string }) {
  const result = await readPathOnboarding({
    owned: { goal, status: "ready", userId },
    tailor: true,
  });

  if (result.status !== "ready") {
    return false;
  }

  const counts = countGuideQuestions(result.onboarding);
  return counts.planQuestions + counts.aboutYouQuestions > 0;
}

async function loadTargetFacts({
  asksSetup,
  client,
  current,
  goalId,
  stops,
  userId,
}: Omit<ViewInput, "finished"> & {
  asksSetup: boolean;
  client: TransactionClient;
  current: Goal | null;
}): Promise<TargetFacts> {
  const [user, goals, mistake, profileState] = await Promise.all([
    client.query.users.findFirst({ columns: { isAnonymous: true }, where: { id: userId } }),
    client.query.goals.findMany({
      columns: { id: true, kind: true, planRevealedAt: true },
      orderBy: (row) => [desc(row.createdAt), desc(row.id)],
      where: {
        kind: { ne: "explain" },
        organizationId: { isNull: true },
        status: "active",
        userId,
      },
      with: {
        plan: {
          columns: {},
          with: { items: { columns: { id: true }, limit: 1, orderBy: { id: "asc" } } },
        },
        primaryCourse: { columns: { instrument: true } },
      },
    }),
    client.query.mistakes.findFirst({
      columns: { id: true },
      where: { ...openVisibleMistakeWhere, userId },
    }),
    goalId ? loadProfileQuestionState({ client, userId }) : null,
  ]);

  const setupQuestionsLeft = Boolean(
    asksSetup &&
    current &&
    current.kind !== "explain" &&
    (await hasSetupQuestionsLeft({ goal: current, userId })),
  );

  const targets: TargetGoal[] = goals.map((goal) => ({
    id: goal.id,
    kind: goal.kind,
    planReady: (goal.plan?.items.length ?? 0) > 0,
    planRevealed: goal.planRevealedAt !== null,
    playsInstrument: Boolean(goal.primaryCourse?.instrument),
  }));

  return {
    current: targets.find((goal) => goal.id === current?.id) ?? null,
    goals: targets,
    hasMistakes: Boolean(mistake),
    isGuest: user?.isAnonymous ?? false,
    profileQuestionsLeft: Boolean(
      current && profileState && getNextProfileQuestion({ goal: current, state: profileState }),
    ),
    setupQuestionsLeft,
    stops: current ? (stops ?? null) : null,
  };
}

function orderMissions(
  missions: readonly MissionState[],
  current: TargetGoal | null,
): MissionState[] {
  const own = missions.find((mission) => getMissionGoalKind(mission.key) === current?.kind);
  const [first, ...rest] = missions;

  return first ? [first, ...(own ? [own] : []), ...rest.filter((mission) => mission !== own)] : [];
}

/**
 * Internal: `userId` comes from the session. The learner's onboarding missions as they stand, or
 * null without them and once they ended. They teach Zoonk's own app across its goals, so someone on
 * a company's plan has none. Makes no write.
 */
export async function loadOnboardingMissionsView({
  client = db,
  finished = [],
  ...input
}: ViewInput): Promise<OnboardingMissionsView | null> {
  const { goalId, userId } = input;

  const [record, found] = await Promise.all([
    client.query.onboardingMissions.findFirst({ where: { userId } }),
    goalId ? client.query.goals.findFirst({ where: { id: goalId, userId } }) : null,
  ]);

  const current = found ?? null;

  if (!record || current?.organizationId || (record.resolvedAt && finished.length === 0)) {
    return null;
  }

  const asksSetup = ![...record.done, ...record.skipped].some((key) =>
    ["personalize", "firstSteps"].includes(key),
  );

  const [missing, facts] = await Promise.all([
    loadMissingSteps(client, userId),
    loadTargetFacts({ ...input, asksSetup, client, current }),
  ]);

  const missions = toMissionStates({ missing, record }).map((mission) => ({
    ...mission,
    steps: mission.steps.map((step) =>
      step.state === "open" ? { ...step, ...toStepTarget(facts, step.key) } : step,
    ),
  }));

  const next = orderMissions(missions, facts.current)
    .flatMap((mission) => mission.steps.map((step) => ({ mission: mission.key, step })))
    .find(({ step }) => step.state === "open" && "opens" in step);

  // A settlement whose transaction rolled back after it ran finished nothing.
  const done = new Set(missions.flatMap(({ key, state }) => (state === "done" ? [key] : [])));

  return {
    finished: finished.filter((key) => done.has(key)),
    missions,
    next: next ? { mission: next.mission, step: next.step.key } : null,
  };
}
