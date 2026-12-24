import "server-only";
import {
  type Filter,
  type Milestone,
  type TransactionClient,
  and,
  countRows,
  or,
  prisma,
  queryRows,
  sql,
} from "@zoonk/db";
import { after } from "next/server";
import { trackLearnerEvents } from "../analytics/track-learner-event";
import {
  CHECKPOINT_LEDGER_KINDS,
  FIGHT_LEDGER_KINDS,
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

type StageCounts = Pick<MilestoneCounts, "finalStages" | "stages">;

async function countFightsWon(userId: string, db: TransactionClient): Promise<StageCounts> {
  const fights = await db.orm.public.LearningEvent.where((row) =>
    and(
      row.endedAt.isNotNull(),
      row.kind.eq("checkpoint"),
      row.lessonKind.in(FIGHT_LEDGER_KINDS),
      row.userId.eq(userId),
    ),
  )
    .select("correctAnswers", "incorrectAnswers", "lessonKind")
    .all();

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

/** A language's path has no fights, so the stages the learner completed by studying stand for them. */
async function countLanguageStages(userId: string, db: TransactionClient): Promise<StageCounts> {
  const [row] = await queryRows(
    sql`
    WITH stages AS (
      SELECT bool_and(item.status <> 'todo')
          AND bool_or(item.kind = 'lesson' AND item.status = 'done') AS complete,
        max(item.position) = max(max(item.position)) OVER (PARTITION BY item.plan_id) AS final
      FROM plan_items item
      JOIN plans plan ON plan.id = item.plan_id
      JOIN goals goal ON goal.id = plan.goal_id
      WHERE goal.user_id = ${userId}::uuid AND goal.kind = 'language' AND item.stage IS NOT NULL
      GROUP BY item.plan_id, item.stage
    )
    SELECT count(*) FILTER (WHERE complete AND final)::int AS "finalStages",
      count(*) FILTER (WHERE complete)::int AS stages
    FROM stages
  `,
    { finalStages: "pg/int4@1", stages: "pg/int4@1" },
    db,
  );

  return row ?? { finalStages: 0, stages: 0 };
}

export async function loadMilestoneCounts(
  userId: string,
  db: TransactionClient = prisma,
): Promise<MilestoneCounts> {
  const [fights, language, capsulesOpened, daysStudied] = await Promise.all([
    countFightsWon(userId, db),
    countLanguageStages(userId, db),
    countRows(
      db.orm.public.LearningEvent.where({
        kind: "review",
        lessonKind: CAPSULE_LEDGER_KIND,
        userId,
      }).limit(GLASSES_TARGETS.capsulesOpened),
    ),
    countRows(
      db.orm.public.DailyProgress.where(LEARNING_DAY_WHERE)
        .where({ userId })
        .limit(GLASSES_TARGETS.daysStudied),
    ),
  ]);

  return {
    capsulesOpened,
    daysStudied,
    finalStages: Math.min(fights.finalStages + language.finalStages, GLASSES_TARGETS.finalStages),
    stages: Math.min(fights.stages + language.stages, GLASSES_TARGETS.stages),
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

function isOneOf(awards: readonly MilestoneAward[]): Filter<"Milestone"> {
  return (milestone) =>
    or(...awards.map(({ key, kind }) => and(milestone.key.eq(key), milestone.kind.eq(kind))));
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

  return tx.orm.public.Milestone.createAll(toMilestoneRows(awards, request.userId), {
    onConflict: "skip",
  });
}

export async function awardMilestones(request: MilestoneRequest): Promise<Milestone[]> {
  const { userId } = request;
  const awards = await listAwards(request, prisma);

  if (awards.length === 0) {
    return [];
  }

  const existing = await prisma.orm.public.Milestone.where({ userId }).where(isOneOf(awards)).all();

  const missing = awards.filter(
    (award) => !existing.some((row) => row.kind === award.kind && row.key === award.key),
  );

  if (missing.length === 0) {
    return [];
  }

  const inserted = await prisma.transaction(async (tx) => {
    await markLearnerChanged(tx, { userId });

    const rows = await tx.orm.public.Milestone.createAll(toMilestoneRows(missing, userId), {
      onConflict: "skip",
    });

    return rows;
  });

  trackAwardedMilestones(userId, inserted);

  return prisma.orm.public.Milestone.where({ userId })
    .where(isOneOf(missing))
    .orderBy((row) => row.earnedAt.asc())
    .all();
}
