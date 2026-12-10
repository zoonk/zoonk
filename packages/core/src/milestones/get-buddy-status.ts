import { type Goal, type UserProgress, prisma } from "@zoonk/db";
import "server-only";
import {
  type BeltLevelResult,
  calculateBeltLevel,
  getBeltStartBrainPower,
} from "@zoonk/utils/belt-level";
import {
  type BuddyEnergyState,
  type BuddyStage,
  getBuddyEnergyState,
  getBuddyStage,
  getNextBuddyStage,
} from "@zoonk/utils/buddy";
import { MS_PER_WEEK } from "@zoonk/utils/date";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { getActivityDay } from "../learner/_utils/activity-day";
import { getStartOfLocalDay } from "../learner/_utils/local-time";
import { getAnswerTimeZone } from "../learner/_utils/owned-goal";
import { readActiveGoal, readLearningProfile } from "../learner/facts/learning-profile";
import { readPreparationInputs } from "../learner/facts/preparation-inputs";
import { getRequestInstant } from "../learner/facts/request-instant";
import { readActiveSubscription } from "../learner/facts/subscription";
import { readUsageTotals } from "../learner/facts/usage-totals";
import { readUserProgress } from "../learner/facts/user-progress";
import { readPathItems } from "../plans/path/path-items";
import { getStartOfWeek, toIsoDate } from "../plans/path/plan-date";
import { type ResolvedBuddy, resolveProfileBuddy } from "../profile/default-buddy";
import { projectPersistedEnergy } from "../progress/energy";
import { isLearningDay } from "../progress/progress-metrics";
import { hasUserLearningProgress } from "../progress/user-progress";
import { type GoalMission } from "../sessions/missions/goal-mission-view";
import { loadGoalMissions } from "../sessions/missions/goal-missions";
import { loadGoalNext } from "../sets/_utils/load-goal-next";
import { getSession } from "../users/get-session";
import { type BuddyDiet, loadBuddyDiet } from "./_utils/buddy-diet";
import { countChallengeWins } from "./_utils/challenge-wins";
import { listAvailableGlasses } from "./_utils/owned-glasses";
import { type BuddyStatusInput } from "./contract";

/** goalId and localDate identify the mission day, which must match adjacent views. */
type BuddyToday = { goalId: string; localDate: string; missions: GoalMission[] };

type BuddyStatus = {
  belt: BeltLevelResult & { totalBrainPower: number };
  /** `current` is null until the learner has learned something: a new buddy has no Energy yet. */
  energy: { current: number | null; state: BuddyEnergyState; studiedToday: boolean };
  collection: { pairs: number; wins: number };
  /** The active goal's missions today; empty without one. */
  goalMissions: GoalMission[];
  nextStage: { belt: string; brainPowerToGo: number; stage: BuddyStage } | null;
  buddy: ResolvedBuddy;
  stage: BuddyStage;
  thisWeek: BuddyDiet;
  /** The active goal's day and its missions; null without an active goal. */
  today: BuddyToday | null;
};

export type BuddyStatusResult =
  | { buddy: BuddyStatus; status: "ready" }
  | { status: "unauthorized" };

async function measureProgress({
  now,
  progress: providedProgress,
  timeZone,
  userId,
}: {
  now: Date;
  progress?: UserProgress | null | Promise<UserProgress | null>;
  timeZone: string;
  userId: string;
}): Promise<{ brainPower: number; energy: number }> {
  const progress =
    providedProgress === undefined
      ? await prisma.userProgress.findUnique({ where: { userId } })
      : await providedProgress;

  if (!progress) {
    return { brainPower: 0, energy: 0 };
  }

  const { currentEnergy } = projectPersistedEnergy({
    persistedEnergy: progress,
    targetDate: getDateInTimeZone({ date: now, timeZone }),
    timeZone,
  });

  return { brainPower: Number(progress.totalBrainPower), energy: currentEnergy };
}

async function loadActiveGoalMissions({ goal, now }: { goal: Goal | null; now: Date }) {
  const next = goal?.status === "active" ? await loadGoalNext({ goal, now }) : null;

  return goal && next
    ? loadGoalMissions({
        goal,
        items: (await readPathItems(goal.userId, goal.id)) ?? [],
        next,
        now,
        readPreparation: () => readPreparationInputs(goal.userId, goal.id),
        readSubscription: readActiveSubscription,
        readUsage: () => readUsageTotals(goal.userId),
      })
    : [];
}

export async function getBuddyStatus(input: BuddyStatusInput): Promise<BuddyStatusResult> {
  "use cache: private";

  const session = await getSession();

  if (!session) {
    return { status: "unauthorized" };
  }

  const userId = session.user.id;

  const [now, goal, profile] = await Promise.all([
    getRequestInstant(),
    readActiveGoal(userId),
    readLearningProfile(userId),
  ]);

  // Account study uses the learner's clock; the saved session still belongs to its goal's day.
  const timeZone = getAnswerTimeZone({
    goal: input.timeZone ? null : goal,
    timeZone: input.timeZone,
  });

  const today = getDateInTimeZone({ date: now, timeZone });
  const weekStart = getStartOfWeek(today);

  const [userProgress, todayRow, owned, wins, thisWeek, goalMissions] = await Promise.all([
    readUserProgress(userId),
    prisma.dailyProgress.findUnique({ where: { userDate: { date: today, userId } } }),
    listAvailableGlasses(userId),
    countChallengeWins(userId),
    loadBuddyDiet({
      from: getStartOfLocalDay({ localDate: weekStart, timeZone }),
      to: getStartOfLocalDay({ localDate: new Date(weekStart.getTime() + MS_PER_WEEK), timeZone }),
      userId,
    }),
    loadActiveGoalMissions({ goal, now }),
  ]);

  const progress = await measureProgress({ now, progress: userProgress, timeZone, userId });
  const belt = calculateBeltLevel(progress.brainPower);
  const next = getNextBuddyStage(belt.color);
  const studiedToday = todayRow ? isLearningDay(todayRow) : false;
  const energy = hasUserLearningProgress(userProgress) ? progress.energy : null;

  return {
    buddy: {
      belt: { ...belt, totalBrainPower: progress.brainPower },
      buddy: resolveProfileBuddy(profile),
      collection: { pairs: owned.length, wins },
      energy: {
        current: energy,
        state: getBuddyEnergyState(energy, { studiedToday }),
        studiedToday,
      },
      goalMissions,
      nextStage: next
        ? {
            ...next,
            brainPowerToGo: Math.max(0, getBeltStartBrainPower(next.belt) - progress.brainPower),
          }
        : null,
      stage: getBuddyStage(belt.color),
      thisWeek,
      today: goal
        ? {
            goalId: goal.id,
            localDate: toIsoDate(getActivityDay({ finishedAt: now, goal })),
            missions: goalMissions,
          }
        : null,
    },
    status: "ready",
  };
}
