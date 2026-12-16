import "server-only";
import { type Milestone, type TransactionClient, prisma } from "@zoonk/db";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import {
  CHECKPOINT_LEDGER_KINDS,
  WEEKLY_TRICKSTER_LEDGER_KIND,
} from "../checkpoints/_utils/checkpoint-results";
import { getPassMark, hasPassedCheckpoint } from "../checkpoints/checkpoint-rules";
import { markLearnerChanged } from "../learner/_utils/mark-learner-changed";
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

/** Counts saturate at glasses targets and are not exact lifetime totals. */
export async function loadMilestoneCounts(
  userId: string,
  db: TransactionClient = prisma,
): Promise<MilestoneCounts> {
  const [bosses, weekly, capsulesOpened, daysStudied] = await Promise.all([
    db.learningEvent.findMany({
      select: { correctAnswers: true, incorrectAnswers: true, lessonKind: true },
      where: {
        endedAt: { not: null },
        kind: "checkpoint",
        lessonKind: { in: [CHECKPOINT_LEDGER_KINDS.boss, CHECKPOINT_LEDGER_KINDS.finalBoss] },
        userId,
      },
    }),
    db.$queryRaw<{ earned: boolean }[]>`
      SELECT EXISTS (
        SELECT 1 FROM learning_events
        WHERE user_id = ${userId}::uuid
          AND ended_at IS NOT NULL
          AND kind = 'checkpoint'
          AND (
            lesson_kind = ${WEEKLY_TRICKSTER_LEDGER_KIND}
            OR (lesson_kind = ${CHECKPOINT_LEDGER_KINDS.weekly}
              AND content_ids->>'conversationId' IS NULL)
          )
      ) OR EXISTS (
        SELECT 1 FROM milestones
        WHERE user_id = ${userId}::uuid AND kind = 'glasses' AND key = 'aviator'
      ) AS earned
    `,
    db.learningEvent.count({
      take: GLASSES_TARGETS.capsulesOpened,
      where: { kind: "review", lessonKind: CAPSULE_LEDGER_KIND, userId },
    }),
    db.dailyProgress.count({
      take: GLASSES_TARGETS.daysStudied,
      where: { ...LEARNING_DAY_WHERE, userId },
    }),
  ]);

  const won = bosses.filter((boss) =>
    hasPassedCheckpoint({
      correct: boss.correctAnswers,
      passMark: getPassMark(boss.correctAnswers + boss.incorrectAnswers),
    }),
  );

  return {
    bigChallenges: weekly[0]?.earned ? GLASSES_TARGETS.bigChallenges : 0,
    bossesWon: Math.min(won.length, GLASSES_TARGETS.bossesWon),
    capsulesOpened,
    daysStudied,
    finalBossesWon: Math.min(
      won.filter((boss) => boss.lessonKind === CHECKPOINT_LEDGER_KINDS.finalBoss).length,
      GLASSES_TARGETS.finalBossesWon,
    ),
  };
}

/**
 * Returns only newly inserted milestones; repeating an award has no effect. Expires no tags: a
 * session's finish keeps its moment and ceremony on screen, so callers expire their own.
 */
type MilestoneRequest = {
  badges?: readonly MilestoneAward[];
  brainPower: { after: number; before: number } | null;
  /** Separately paid rewards retain their own intervals, including across account linking. */
  brainPowerRewards?: readonly BrainPowerReward[];
  userId: string;
};

async function listAwards(
  { badges = [], brainPower, brainPowerRewards = [], userId }: MilestoneRequest,
  db: TransactionClient,
): Promise<MilestoneAward[]> {
  const counts = await loadMilestoneCounts(userId, db);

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

  return tx.milestone.createManyAndReturn({
    data: toMilestoneRows(awards, request.userId),
    skipDuplicates: true,
  });
}

export async function awardMilestones(request: MilestoneRequest): Promise<Milestone[]> {
  const { userId } = request;
  const awards = await listAwards(request, prisma);

  if (awards.length === 0) {
    return [];
  }

  const byAward = awards.map((award) => ({ key: award.key, kind: award.kind }));
  const existing = await prisma.milestone.findMany({ where: { OR: byAward, userId } });

  const missing = awards.filter(
    (award) => !existing.some((row) => row.kind === award.kind && row.key === award.key),
  );

  if (missing.length === 0) {
    return [];
  }

  const inserted = await prisma.$transaction(async (tx) => {
    await markLearnerChanged(tx, { userId });

    const rows = await tx.milestone.createManyAndReturn({
      data: toMilestoneRows(missing, userId),
      skipDuplicates: true,
    });

    return rows;
  });

  trackAwardedMilestones(userId, inserted);

  return prisma.milestone.findMany({
    orderBy: { earnedAt: "asc" },
    where: { OR: missing.map((award) => ({ key: award.key, kind: award.kind })), userId },
  });
}
