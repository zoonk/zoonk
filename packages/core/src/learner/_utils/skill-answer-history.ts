import "server-only";
import { type TransactionClient, queryRows, sql } from "@zoonk/db";

const RECENT_SKILL_ANSWERS = 10;

/** Each skill's latest answers that count as evidence, newest first, as a notebook cause weighs them. */
export type RecentSkillAnswers = Map<string, boolean[]>;

/** One read for every skill: answers recorded later in the same batch are added with `addRecentAnswer`. */
export async function loadRecentSkillAnswers({
  skillIds,
  transaction,
  userId,
}: {
  skillIds: readonly string[];
  transaction: TransactionClient;
  userId: string;
}): Promise<RecentSkillAnswers> {
  const ids = [...new Set(skillIds)];

  if (ids.length === 0) {
    return new Map();
  }

  const rows = await queryRows(
    sql`
    SELECT skill.id AS "skillId", recent.is_correct AS "isCorrect"
    FROM unnest(${ids}::uuid[]) AS skill(id)
    CROSS JOIN LATERAL (
      SELECT is_correct, answered_at, id FROM attempts
      WHERE user_id = ${userId}::uuid AND skill_id = skill.id
        AND (evidence IS NOT NULL OR answer #> '{practiceMistakeId}' IS NULL)
      ORDER BY answered_at DESC, id DESC
      LIMIT ${RECENT_SKILL_ANSWERS}
    ) AS recent
    ORDER BY skill.id, recent.answered_at DESC, recent.id DESC
  `,
    { isCorrect: "pg/bool@1", skillId: "pg/text@1" },
    transaction,
  );

  return rows.reduce<RecentSkillAnswers>(
    (recent, row) => recent.set(row.skillId, [...(recent.get(row.skillId) ?? []), row.isCorrect]),
    new Map(),
  );
}

export function countRecentAnswers(
  recent: RecentSkillAnswers,
  skillId: string | null,
): { correct: number; total: number } {
  const answers = skillId ? (recent.get(skillId) ?? []) : [];
  return { correct: answers.filter(Boolean).length, total: answers.length };
}

export function addRecentAnswer(
  recent: RecentSkillAnswers,
  { isCorrect, skillId }: { isCorrect: boolean; skillId: string | null },
): void {
  if (skillId) {
    recent.set(skillId, [isCorrect, ...(recent.get(skillId) ?? [])].slice(0, RECENT_SKILL_ANSWERS));
  }
}

export async function loadSkillHistory({
  skillId,
  transaction,
  userId,
}: {
  skillId: string | null;
  transaction: TransactionClient;
  userId: string;
}) {
  const [before, recent] = await Promise.all([
    skillId ? transaction.orm.public.LearnerSkill.where({ skillId, userId }).first() : null,
    loadRecentSkillAnswers({ skillIds: skillId ? [skillId] : [], transaction, userId }),
  ]);

  return { before, recent: countRecentAnswers(recent, skillId) };
}
