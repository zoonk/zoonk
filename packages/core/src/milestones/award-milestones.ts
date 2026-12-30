import "server-only";
import { type Milestone, type TransactionClient, db, tables } from "@zoonk/db";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import {
  CHECKPOINT_LEDGER_KINDS,
  FIGHT_LEDGER_KINDS,
} from "../checkpoints/_utils/checkpoint-results";
import { getPassMark, hasPassedCheckpoint } from "../checkpoints/checkpoint-rules";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
import { readStageIds } from "../plans/path/saved-stage-ids";
import { listNumberedStages, listStageGroups, listStages } from "../plans/path/stages";
import { LEARNING_DAY_WHERE } from "../progress/progress-metrics";
import { type BrainPowerReward } from "./milestone-reward";
import {
  GLASSES_TARGETS,
  type MilestoneAward,
  type MilestoneCounts,
  getCrossedMilestones,
  getEarnedGlasses,
} from "./milestone-rules";

export const CAPSULE_LEDGER_KIND = "capsule";

export function trackAwardedMilestones(userId: string, milestones: readonly Milestone[]): void {
  if (milestones.length > 0) {
    after(() =>
      trackLearnerEvents({
        events: milestones.map((milestone) => ({
          name: "Milestone Earned" as const,
          properties: {
            key: milestone.key,
            milestone: milestone.kind === "buddyStage" ? "buddy_stage" : milestone.kind,
          },
        })),
        userId,
      }),
    );
  }
}

type StageCounts = Pick<MilestoneCounts, "finalStages" | "stages">;

async function countFightsWon(userId: string, client: TransactionClient): Promise<StageCounts> {
  const fights = await client.query.learningEvents.findMany({
    columns: { correctAnswers: true, incorrectAnswers: true, lessonKind: true },
    where: {
      endedAt: { isNotNull: true },
      kind: "checkpoint",
      lessonKind: { in: [...FIGHT_LEDGER_KINDS] },
      userId,
    },
  });

  const won = fights.filter((fight) =>
    hasPassedCheckpoint({
      correct: fight.correctAnswers,
      passMark: getPassMark(fight.correctAnswers + fight.incorrectAnswers),
    }),
  );

  return {
    finalStages: won.filter((fight) => fight.lessonKind === CHECKPOINT_LEDGER_KINDS.finalBoss)
      .length,
    stages: won.length,
  };
}

/** A language's path has no fights, so the stages a call comes after, once studied, stand for one. */
async function countLanguageGroups(
  userId: string,
  client: TransactionClient,
): Promise<StageCounts> {
  const plans = await client.query.plans.findMany({
    columns: { inputsKey: true, lastStage: true },
    where: { goal: { kind: "language", userId } },
    with: {
      items: {
        columns: {
          chapterId: true,
          facts: true,
          id: true,
          kind: true,
          lessons: true,
          skillId: true,
          stage: true,
          stageId: true,
          status: true,
        },
        orderBy: { position: "asc" },
      },
    },
  });

  const groups = plans.map((plan) =>
    listStageGroups(listStages(readStageIds(plan))).flatMap(({ closer, stages }) => {
      const lessons = listNumberedStages(stages).flatMap((stage) => stage.lessons);

      return lessons.length === 0
        ? []
        : [
            closer?.status !== "todo" &&
              lessons.some((item) => item.status === "done") &&
              lessons.every((item) => item.status !== "todo"),
          ];
    }),
  );

  return {
    finalStages: groups.filter((own) => own.at(-1)).length,
    stages: groups.flat().filter(Boolean).length,
  };
}

export async function loadMilestoneCounts(
  userId: string,
  client: TransactionClient = db,
): Promise<MilestoneCounts> {
  const [fights, language, capsulesOpened, daysStudied] = await Promise.all([
    countFightsWon(userId, client),
    countLanguageGroups(userId, client),
    client.query.learningEvents.findMany({
      columns: { id: true },
      limit: GLASSES_TARGETS.capsulesOpened,
      where: { kind: "review", lessonKind: CAPSULE_LEDGER_KIND, userId },
    }),
    client.query.dailyProgress.findMany({
      columns: { id: true },
      limit: GLASSES_TARGETS.daysStudied,
      where: { ...LEARNING_DAY_WHERE, userId },
    }),
  ]);

  return {
    capsulesOpened: capsulesOpened.length,
    daysStudied: daysStudied.length,
    finalStages: Math.min(fights.finalStages + language.finalStages, GLASSES_TARGETS.finalStages),
    stages: Math.min(fights.stages + language.stages, GLASSES_TARGETS.stages),
  };
}

type MilestoneRequest = {
  badges?: readonly MilestoneAward[];
  brainPower: { after: number; before: number } | null;
  /** Separately paid rewards retain their own intervals, including across account linking. */
  brainPowerRewards?: readonly BrainPowerReward[];
  userId: string;
};

async function listAwards(
  { badges = [], brainPower, brainPowerRewards = [], userId }: MilestoneRequest,
  client: TransactionClient,
): Promise<MilestoneAward[]> {
  const counts = await loadMilestoneCounts(userId, client);

  return [
    ...getEarnedGlasses(counts),
    ...[...(brainPower ? [brainPower] : []), ...brainPowerRewards].flatMap((reward) =>
      getCrossedMilestones(reward),
    ),
    ...badges,
  ];
}

function toMilestoneRows(awards: readonly MilestoneAward[], userId: string) {
  return awards.map((award) => ({
    ...award,
    ...(award.kind === "badge" && { earnedAt: new Date() }),
    userId,
  }));
}

/** The same awards inside a learner write that already holds the learner, so they commit with it. */
export async function awardMilestonesIn(
  tx: TransactionClient,
  request: MilestoneRequest,
): Promise<Milestone[]> {
  const awards = await listAwards(request, tx);

  if (awards.length === 0) {
    return [];
  }

  return tx
    .insert(tables.milestones)
    .values(toMilestoneRows(awards, request.userId))
    .onConflictDoNothing()
    .returning();
}

/**
 * Expires no tags: a session's finish keeps its moment and ceremony on screen, so callers expire
 * their own.
 */
export async function awardMilestones(request: MilestoneRequest): Promise<Milestone[]> {
  const { userId } = request;
  const awards = await listAwards(request, db);

  if (awards.length === 0) {
    return [];
  }

  const byAward = awards.map((award) => ({ key: award.key, kind: award.kind }));
  const existing = await db.query.milestones.findMany({ where: { OR: byAward, userId } });

  const missing = awards.filter(
    (award) => !existing.some((row) => row.kind === award.kind && row.key === award.key),
  );

  if (missing.length === 0) {
    return [];
  }

  const inserted = await db.transaction(async (tx) => {
    await markLearnerChanged(tx, { userId });

    return tx
      .insert(tables.milestones)
      .values(toMilestoneRows(missing, userId))
      .onConflictDoNothing()
      .returning();
  });

  trackAwardedMilestones(userId, inserted);

  return inserted;
}
