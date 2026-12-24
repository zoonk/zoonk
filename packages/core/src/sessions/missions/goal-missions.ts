import "server-only";
import { type Goal, type TransactionClient, and, param, preparedRead, prisma } from "@zoonk/db";
import { type findActiveSubscription } from "../../auth/subscription";
import {
  type UsageTotals,
  getUsageCounts,
  loadUsageTotals,
} from "../../entitlements/_utils/usage-counts";
import { getActivityDay } from "../../learner/_utils/activity-day";
import { getLearnerTier } from "../../lookahead/learner-lookahead";
import { type PracticeMistake } from "../../mistakes/mistake-practice-eligibility";
import { type PathItem, loadPathItems } from "../../plans/path/path-items";
import { parsePlanSettings } from "../../plans/path/plan-state";
import { readPracticeAmount } from "../../plans/path/study-choices";
import { type loadPreparationInputs } from "../../preparation/_utils/load-preparation-inputs";
import { type GoalAgenda } from "../../stops/goal-next-contract";
import { type Mission } from "../missions";
import { hasMissionAllowance } from "./candidate-allowance";
import { type MissionDocument, type MissionPick, readMissionDocument } from "./catalog";
import { withChapterTitles } from "./chapter-titles";
import { countMissionDone, loadDayActivity } from "./goal-mission-activity";
import { type GoalMission, toGoalMission } from "./goal-mission-view";
import { languageCandidates } from "./language-candidates";
import { type GoalMissionFacts, pickGoalMissions } from "./pick-goal-missions";
import { practiceMistakesCandidate } from "./practice-mistakes";
import { weakAreaCandidate } from "./weak-area";

const RECENT_SESSIONS = 7;
const OUTSIDE_KINDS = ["askBuddy", "call", "pronunciation"] as const;

/** Facts a GET already read for its page; without them, they're read fresh. */
type MissionReads = {
  readItems?: () => Promise<readonly PathItem[] | null>;
  readMistakes?: () => Promise<readonly PracticeMistake[]>;
  readPreparation?: () => ReturnType<typeof loadPreparationInputs>;
  readSubscription?: typeof findActiveSubscription;
  readUsage?: () => Promise<UsageTotals>;
};

type GoalMissionInput = MissionReads & {
  goal: Goal;
  items?: readonly PathItem[];
  /** A GET passes the stops while they're read: only the picking waits for them. */
  next: GoalAgenda | Promise<GoalAgenda | null>;
  now: Date;
};

const readOnboardingEnd = preparedRead({ userId: param.uuid }, (values) =>
  prisma.orm.public.OnboardingMissions.where({ userId: values.userId })
    .select("resolvedAt")
    .prepared.first(),
);

/**
 * Daily missions wait while the learner's onboarding missions last, and start the local day after
 * they end, so a day never changes its missions halfway. A company's plan has only daily ones.
 */
async function isOnboardingDay({ goal, now }: Pick<GoalMissionInput, "goal" | "now">) {
  if (goal.organizationId) {
    return false;
  }

  const onboarding = await readOnboardingEnd({ userId: goal.userId });

  if (!onboarding) {
    return false;
  }

  return (
    !onboarding.resolvedAt ||
    getActivityDay({ finishedAt: onboarding.resolvedAt, goal }) >=
      getActivityDay({ finishedAt: now, goal })
  );
}

/** Every onboarding mission ended on this local day: the daily missions start the next one. */
export async function endedOnboardingToday({
  goal,
  now,
}: {
  goal: Pick<Goal, "organizationId" | "timezone" | "userId">;
  now: Date;
}): Promise<boolean> {
  if (goal.organizationId) {
    return false;
  }

  const onboarding = await prisma.orm.public.OnboardingMissions.where({ userId: goal.userId })
    .select("resolvedAt")
    .first();

  return Boolean(
    onboarding?.resolvedAt &&
    getActivityDay({ finishedAt: onboarding.resolvedAt, goal }).getTime() ===
      getActivityDay({ finishedAt: now, goal }).getTime(),
  );
}

async function listDoneOutside({ goal, now }: { goal: Goal; now: Date }): Promise<MissionPick[]> {
  const picks = OUTSIDE_KINDS.map((kind) => ({ anchor: {}, kind, total: 1 }));
  const localDate = getActivityDay({ finishedAt: now, goal });
  const activity = await loadDayActivity({ goal, localDate, picks });

  return picks.filter((pick) => countMissionDone({ activity, pick }) > 0);
}

async function loadOutsideCandidates({
  goal,
  items,
  now,
  readMistakes,
  readSubscription,
  readUsage,
}: Omit<GoalMissionInput, "items" | "next"> & { items: readonly PathItem[] }): Promise<
  MissionPick[]
> {
  const { userId } = goal;

  const [tier, usage, done, mistakes] = await Promise.all([
    getLearnerTier(userId, readSubscription),
    readUsage ? readUsage() : loadUsageTotals({ client: prisma, now, userId }),
    listDoneOutside({ goal, now }),
    practiceMistakesCandidate({ goal, now, readMistakes }),
  ]);

  const language = await languageCandidates({
    goal,
    items: items.map((item) => ({ ...item, titleSnapshot: item.title })),
    now,
    tier,
    usage,
    userId,
  });

  const canAsk = hasMissionAllowance({
    counts: tier === "guest" ? null : getUsageCounts(usage, "tutorMessage"),
    kind: "tutorMessage",
    now,
    tier,
  });

  const open: MissionPick[] = [
    ...(mistakes ? [mistakes] : []),
    ...language,
    ...(canAsk
      ? [{ anchor: {}, kind: "askBuddy" as const, opens: { kind: "buddy" as const }, total: 1 }]
      : []),
  ];

  // Doing one can use up what offered it, such as the day's last question to the buddy.
  return [...open, ...done.filter((pick) => !open.some(({ kind }) => kind === pick.kind))];
}

const readPlanSettings = preparedRead({ goalId: param.uuid }, (values) =>
  prisma.orm.public.Plan.where({ goalId: values.goalId }).select("settings").prepared.first(),
);

/** A learner who took practice out of their plan isn't sent to practise by a mission either. */
async function hasPracticeOff({ goal, now }: Pick<GoalMissionInput, "goal" | "now">) {
  const plan = await readPlanSettings({ goalId: goal.id });

  return (
    plan !== null &&
    readPracticeAmount({
      settings: parsePlanSettings(plan.settings),
      today: getActivityDay({ finishedAt: now, goal }),
    }) === "off"
  );
}

async function pickMissions(
  facts: GoalMissionFacts,
  input: Pick<GoalMissionInput, "goal" | "now" | "readPreparation">,
): Promise<MissionPick[]> {
  if (input.goal.kind === "language" || (await hasPracticeOff(input))) {
    return pickGoalMissions(facts);
  }

  const picks = pickGoalMissions({
    ...facts,
    outside: [...facts.outside, { anchor: {}, kind: "weakSpot", total: 1 }],
  });

  if (!picks.some(({ kind }) => kind === "weakSpot")) {
    return picks;
  }

  const weakArea = await weakAreaCandidate(input);

  return weakArea
    ? picks.map((pick) => (pick.kind === "weakSpot" ? weakArea : pick))
    : pickGoalMissions(facts);
}

const readRecentMissions = preparedRead(
  { before: param.day, goalId: param.uuid, userId: param.uuid },
  (values) =>
    prisma.orm.public.StudySession.where((row) =>
      and(
        row.goalId.eq(values.goalId),
        row.localDate.lt(values.before),
        row.userId.eq(values.userId),
      ),
    )
      .orderBy((row) => row.localDate.desc())
      .limit(RECENT_SESSIONS)
      .select("missions")
      .prepared.all(),
);

/**
 * Internal. The day's three missions for the write that creates the goal's record of `now`'s day,
 * saved as its `missions`. Load them before the write's transaction.
 */
export async function loadMissionDocument({
  items: knownItems,
  ...input
}: GoalMissionInput): Promise<MissionDocument> {
  const { goal, now } = input;

  if (goal.status !== "active" || (await isOnboardingDay(input))) {
    return { picks: [], source: "path", version: 1 };
  }

  const listed = (async () =>
    knownItems ??
    (input.readItems ? await input.readItems() : await loadPathItems({ goalId: goal.id })) ??
    [])();

  const [next, items, outside, recent] = await Promise.all([
    input.next,
    listed,
    listed.then((read) => loadOutsideCandidates({ ...input, items: read })),
    readRecentMissions({
      before: getActivityDay({ finishedAt: now, goal }),
      goalId: goal.id,
      userId: goal.userId,
    }),
  ]);

  if (!next || next.status === "finished") {
    return { picks: [], source: "path", version: 1 };
  }

  const picks = await pickMissions(
    {
      items,
      next,
      outside,
      recentPicks: recent.map(
        ({ missions }) => readMissionDocument(missions)?.picks.map((pick) => pick.kind) ?? [],
      ),
    },
    input,
  );

  return { picks: await withChapterTitles(picks), source: "path", version: 1 };
}

export type DayMissionPick = { done: number; pick: MissionPick };

const readDayMissions = preparedRead(
  { goalId: param.uuid, localDate: param.day, userId: param.uuid },
  (values) =>
    prisma.orm.public.StudySession.where({
      goalId: values.goalId,
      localDate: values.localDate,
      userId: values.userId,
    })
      .select("missions")
      .prepared.first(),
);

/**
 * Internal. The goal's picks on `now`'s day with how much of each was done, the same before and
 * after its first write saves them. They rest only on which stops are left.
 */
export async function loadGoalMissionPicks(input: GoalMissionInput): Promise<DayMissionPick[]> {
  const { goal, now } = input;
  const localDate = getActivityDay({ finishedAt: now, goal });

  const readDocument = async () => {
    const record = await readDayMissions({ goalId: goal.id, localDate, userId: goal.userId });

    return readMissionDocument(record?.missions) ?? loadMissionDocument(input);
  };

  const [{ picks }] = await Promise.all([readDocument(), input.next]);

  if (picks.length === 0) {
    return [];
  }

  const activity = await loadDayActivity({ goal, localDate, picks });
  const counted = picks.map((pick) => ({ done: countMissionDone({ activity, pick }), pick }));
  const owed = counted.some(({ done, pick }) => pick.kind === "weakSpot" && done < pick.total);

  // A practice mission picked before the learner took practice out goes, unless it's done.
  return owed && (await hasPracticeOff(input))
    ? counted.filter(({ done, pick }) => pick.kind !== "weakSpot" || done >= pick.total)
    : counted;
}

/** The picks as missions, opened from the stops in `next`. */
export function toGoalMissions({
  goalId,
  next,
  picks,
}: {
  goalId: string;
  next: GoalAgenda;
  picks: readonly DayMissionPick[];
}): GoalMission[] {
  return picks.flatMap(({ done, pick }) => toGoalMission({ done, goalId, next, pick }) ?? []);
}

/** Internal. The goal's missions on `now`'s day, the same before and after its first write saves them. */
export async function loadGoalMissions(input: GoalMissionInput): Promise<GoalMission[]> {
  const [picks, next] = await Promise.all([loadGoalMissionPicks(input), input.next]);
  return next ? toGoalMissions({ goalId: input.goal.id, next, picks }) : [];
}

/** Each saved pick with how much of it was done that day, for settling and for what a finish says. */
export async function loadMissionCounts({
  client,
  goal,
  localDate,
  picks,
}: {
  client: TransactionClient;
  goal: Goal;
  localDate: Date;
  picks: readonly MissionPick[];
}): Promise<Mission[]> {
  const activity = await loadDayActivity({ client, goal, localDate, picks });

  return picks.map((pick) => {
    const counted = Math.max(pick.done ?? 0, countMissionDone({ activity, pick }));
    const done = Math.min(pick.total, counted);

    return {
      ...(pick.detail && { detail: pick.detail }),
      done,
      kind: pick.kind,
      ...(pick.opens && { opens: pick.opens }),
      status: done >= pick.total ? "done" : "todo",
      total: pick.total,
    };
  });
}
