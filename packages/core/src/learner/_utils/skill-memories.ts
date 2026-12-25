import "server-only";
import { randomUUIDv7 } from "node:crypto";
import { type LearnerSkill, type TransactionClient, sql, tables } from "@zoonk/db";
import { type SkillReview } from "../answer-events";
import { type GradedAnswer } from "../answer-rating";
import { NEW_SKILL_MEMORY, reviewSkillMemory } from "../fsrs-scheduler";

/**
 * The learner's memory of each skill a batch of answers touches, as it stands after the answers
 * decided so far. Reviews apply in answer order and are written once per skill.
 */
export type SkillMemories = {
  changed: Set<string>;
  current: Map<string, LearnerSkill>;
  /** The reps each existing row had when read, which its write must still find. */
  readReps: Map<string, number>;
  userId: string;
};

export async function loadSkillMemories({
  skillIds,
  transaction,
  userId,
}: {
  skillIds: readonly string[];
  transaction: TransactionClient;
  userId: string;
}): Promise<SkillMemories> {
  const rows =
    skillIds.length > 0
      ? await transaction.query.learnerSkills.findMany({
          where: { skillId: { in: [...new Set(skillIds)] }, userId },
        })
      : [];

  return {
    changed: new Set(),
    current: new Map(rows.map((row) => [row.skillId, row])),
    readReps: new Map(rows.map((row) => [row.skillId, row.reps])),
    userId,
  };
}

export function reviewSkill(
  memories: SkillMemories,
  {
    answer,
    learning,
    reviewedAt,
    skillId,
    timeZone,
  }: {
    answer: GradedAnswer;
    /** An answer while learning, not a diagnostic: see `reviewSkillMemory`. */
    learning: boolean;
    reviewedAt: Date;
    skillId: string;
    timeZone: string;
  },
): SkillReview {
  const now = new Date();

  const before = memories.current.get(skillId) ?? {
    ...NEW_SKILL_MEMORY,
    createdAt: now,
    helpedAt: null,
    id: randomUUIDv7(),
    skillId,
    updatedAt: now,
    userId: memories.userId,
  };

  const after = {
    ...before,
    ...reviewSkillMemory({ answer, learning, memory: before, reviewedAt, timeZone }),
  };

  memories.current.set(skillId, after);
  memories.changed.add(skillId);

  return { after, before };
}

async function updateSkills(rows: LearnerSkill[], memories: SkillMemories, tx: TransactionClient) {
  if (rows.length === 0) {
    return;
  }

  const { rowCount } = await tx.execute<never>(sql`
    UPDATE learner_skills AS skill
    SET difficulty = memory.difficulty,
      due = memory.due,
      lapses = memory.lapses,
      last_reviewed_at = memory.last_reviewed_at,
      recall_days = memory.recall_days,
      reps = memory.reps,
      stability = memory.stability,
      state = memory.state::"MasteryState",
      updated_at = now()
    FROM unnest(
      ${sql.param(rows.map((row) => row.id))}::uuid[],
      ${sql.param(rows.map((row) => memories.readReps.get(row.skillId) ?? 0))}::int[],
      ${sql.param(rows.map((row) => row.difficulty))}::float8[],
      ${sql.param(rows.map((row) => row.due?.toISOString() ?? null))}::timestamp[],
      ${sql.param(rows.map((row) => row.lapses))}::int[],
      ${sql.param(rows.map((row) => row.lastReviewedAt?.toISOString() ?? null))}::timestamp[],
      ${sql.param(rows.map((row) => row.recallDays))}::int[],
      ${sql.param(rows.map((row) => row.reps))}::int[],
      ${sql.param(rows.map((row) => row.stability))}::float8[],
      ${sql.param(rows.map((row) => row.state))}::text[]
    ) AS memory(id, read_reps, difficulty, due, lapses, last_reviewed_at, recall_days, reps,
      stability, state)
    WHERE skill.id = memory.id AND skill.reps = memory.read_reps
  `);

  const updated = rowCount ?? 0;

  // Answers lock the learner first, so another write can't have moved these rows since they were read.
  if (updated !== rows.length) {
    throw new Error("A learner skill changed while this learner's answers were recorded.");
  }
}

/** Writes each changed skill once: new rows together, then every existing row in one statement. */
export async function writeSkillMemories(
  memories: SkillMemories,
  transaction: TransactionClient,
): Promise<void> {
  const rows = [...memories.changed].flatMap((skillId) => memories.current.get(skillId) ?? []);
  const created = rows.filter((row) => !memories.readReps.has(row.skillId));

  if (created.length > 0) {
    await transaction.insert(tables.learnerSkills).values(created);
  }

  await updateSkills(
    rows.filter((row) => memories.readReps.has(row.skillId)),
    memories,
    transaction,
  );
}
