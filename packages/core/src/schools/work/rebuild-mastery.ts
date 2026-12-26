import "server-only";
import { asc, sql, tables } from "@zoonk/db";
import { isJsonObject } from "@zoonk/utils/json";
import { z } from "zod";
import {
  NEW_SKILL_MEMORY,
  type SkillMemory,
  reviewSkillMemory,
} from "../../learner/fsrs-scheduler";
import { type ReadsOf } from "../access/in-schools";
import { readSavedAnswer, toGradedAnswer } from "./saved-answer";

type MasteryDb = ReadsOf<"enrollments" | "workAnswers">;

export type PersonSkill = { personId: string; skillId: string };

const broughtMemorySchema = z.object({
  difficulty: z.number(),
  due: z.coerce.date().nullable(),
  lapses: z.int(),
  lastReviewedAt: z.coerce.date().nullable(),
  recallDays: z.int(),
  reps: z.int(),
  stability: z.number(),
  state: z.enum(["learning", "mastered", "new", "solid"]),
});

/** What a student knew when they came from another school, under `skills` in their enrollment's `brought`. */
const broughtSkillsSchema = z.object({
  skills: z.record(z.string(), broughtMemorySchema).optional(),
});

function readBrought(rows: readonly { brought: unknown; personId: string }[]) {
  const memories = new Map<string, SkillMemory>();

  for (const { brought, personId } of rows) {
    const skills = isJsonObject(brought) ? broughtSkillsSchema.parse(brought).skills : null;

    for (const [skillId, memory] of Object.entries(skills ?? {})) {
      memories.set(`${personId}:${skillId}`, memory);
    }
  }

  return memories;
}

/** Two changes to one student's skill take turns, always in the same order, so neither loses the other's. */
async function lockMasteries(db: MasteryDb, pairs: readonly PersonSkill[]) {
  await db
    .insert(tables.masteries)
    .values([...pairs])
    .onConflictDoNothing();

  await db.execute(sql`
    SELECT mastery.id FROM masteries mastery
    JOIN unnest(${sql.param(pairs.map((pair) => pair.personId))}::uuid[], ${sql.param(pairs.map((pair) => pair.skillId))}::uuid[])
      AS changed(person_id, skill_id) USING (person_id, skill_id)
    ORDER BY mastery.person_id, mastery.skill_id
    FOR UPDATE OF mastery`);
}

type ReviewedAnswer = {
  answer: unknown;
  answeredAt: Date;
  personId: string;
  skillId: string | null;
  verdict: string;
};

/** A test's miss on something never taught says nothing about what they remember. */
function review({
  answers,
  start,
  timeZone,
}: {
  answers: readonly ReviewedAnswer[];
  start: SkillMemory;
  timeZone: string;
}): SkillMemory {
  return answers.reduce((memory, { answer, answeredAt, verdict }) => {
    const saved = readSavedAnswer(answer);
    const isCorrect = verdict === "right";

    return saved.teaches || isCorrect || memory.reps > 0
      ? reviewSkillMemory({
          answer: toGradedAnswer({ isCorrect, saved }),
          learning: saved.teaches,
          memory,
          reviewedAt: answeredAt,
          timeZone,
        })
      : memory;
  }, start);
}

/**
 * What a student knows is never added to: it's worked out from every answer that counts, starting from what
 * they brought, whenever one of them is new or changes.
 */
export async function rebuildMastery({
  db,
  pairs: changed,
  timeZone,
}: {
  db: MasteryDb;
  pairs: readonly PersonSkill[];
  timeZone: string;
}): Promise<void> {
  const pairs = [
    ...new Map(changed.map((pair) => [`${pair.personId}:${pair.skillId}`, pair])).values(),
  ].toSorted((a, b) =>
    `${a.personId}:${a.skillId}`.localeCompare(`${b.personId}:${b.skillId}`, "en"),
  );

  if (pairs.length === 0) {
    return;
  }

  await lockMasteries(db, pairs);
  const personIds = [...new Set(pairs.map((pair) => pair.personId))];

  const answers = await db.query.workAnswers.findMany({
    columns: { answer: true, answeredAt: true, personId: true, skillId: true, verdict: true },
    orderBy: (row) => [asc(row.answeredAt), asc(row.id)],
    where: {
      personId: { in: [...personIds] },
      skillId: { in: [...new Set(pairs.map((pair) => pair.skillId))] },
      verdict: { in: ["right", "wrong"] },
    },
  });

  const brought = readBrought(
    await db.query.enrollments.findMany({
      columns: { brought: true, personId: true },
      orderBy: { startsOn: "asc" },
      where: { personId: { in: [...personIds] } },
    }),
  );

  const memories = pairs.map(({ personId, skillId }) =>
    review({
      answers: answers.filter(
        (answer) => answer.personId === personId && answer.skillId === skillId,
      ),
      start: brought.get(`${personId}:${skillId}`) ?? NEW_SKILL_MEMORY,
      timeZone,
    }),
  );

  await db.execute(sql`
    UPDATE masteries SET
      state = next.state::"MasteryState", stability = next.stability, difficulty = next.difficulty,
      due = next.due, last_reviewed_at = next.last_reviewed_at, reps = next.reps,
      lapses = next.lapses, recall_days = next.recall_days, updated_at = now()
    FROM unnest(
      ${sql.param(pairs.map((pair) => pair.personId))}::uuid[],
      ${sql.param(pairs.map((pair) => pair.skillId))}::uuid[],
      ${sql.param(memories.map((memory) => memory.state))}::text[],
      ${sql.param(memories.map((memory) => memory.stability))}::float8[],
      ${sql.param(memories.map((memory) => memory.difficulty))}::float8[],
      ${sql.param(memories.map((memory) => memory.due?.toISOString() ?? null))}::timestamp[],
      ${sql.param(memories.map((memory) => memory.lastReviewedAt?.toISOString() ?? null))}::timestamp[],
      ${sql.param(memories.map((memory) => memory.reps))}::int[],
      ${sql.param(memories.map((memory) => memory.lapses))}::int[],
      ${sql.param(memories.map((memory) => memory.recallDays))}::int[]
    ) AS next(person_id, skill_id, state, stability, difficulty, due, last_reviewed_at, reps, lapses, recall_days)
    WHERE masteries.person_id = next.person_id AND masteries.skill_id = next.skill_id`);
}
