import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { listRunningTries } from "../tests/list-running-tries";
import { LAST_ANSWERS, type SkillLevel, findSkillLevel } from "./skill-level";

/** One student and one skill they answered something about. */
export type SkillStanding = {
  /** When they last were asked about it. */
  answeredAt: Date;
  /** The ones that say it, by id, the newest first. */
  answerIds: string[];
  /** Null after a single answer. */
  level: SkillLevel | null;
  personId: string;
  right: number;
  skillId: string;
};

/** What somebody doesn't know yet: what needs a hand first, and of two alike what they were asked about last. */
export function listToLearn(standings: readonly SkillStanding[]): SkillStanding[] {
  return standings
    .filter(({ level }) => level === "needsHand" || level === "gettingThere")
    .toSorted(
      (a, b) =>
        Number(a.level === "gettingThere") - Number(b.level === "gettingThere") ||
        b.answeredAt.getTime() - a.answeredAt.getTime() ||
        a.skillId.localeCompare(b.skillId, "en"),
    );
}

/**
 * Each student's last four answers on each skill, whatever asked it: a lesson, practice, cards or a test. Only a first
 * try counts, since the next one comes after they saw what was wrong. A question is counted once, by its newest answer,
 * because a lesson's own is in the bank too and a practice after it asks the same thing. What a test this person may
 * not read yet asked isn't here.
 *
 * Nothing of this is stored: a class of 35 with every skill of its year is read in about 20 ms.
 */
export async function readSkillLevels({
  db,
  now,
  personIds,
  school,
  skillIds = null,
  teaches,
  until = null,
}: {
  db: SchoolsDb;
  now: Date;
  personIds: readonly string[];
  school: Pick<SchoolFacts, "timeZone">;
  /** Every skill they were asked about when it's left out. */
  skillIds?: readonly string[] | null;
  teaches: boolean;
  /** Where they stood at that moment, such as a term's end. Where they stand now when it's left out. */
  until?: Date | null;
}): Promise<SkillStanding[]> {
  if (personIds.length === 0 || skillIds?.length === 0) {
    return [];
  }

  const running = await listRunningTries({
    db,
    now,
    school,
    teaches,
    where: { works: { personId: { in: [...personIds] } } },
  });

  const { rows } = await db.execute<
    Omit<SkillStanding, "level" | "right"> & { isRight: boolean[] }
  >(sql`
    SELECT person_id AS "personId", skill_id AS "skillId", max(answered_at) AS "answeredAt",
      array_agg(id ORDER BY place) AS "answerIds", array_agg(is_right ORDER BY place) AS "isRight"
    FROM (
      SELECT *, row_number() OVER (
        PARTITION BY person_id, skill_id ORDER BY answered_at DESC, id DESC
      ) AS place
      FROM (
        SELECT DISTINCT ON (answer.person_id, answer.skill_id, COALESCE(answer.item_id::text, answer.question_key))
          answer.id, answer.person_id, answer.skill_id, answer.answered_at, answer.verdict = 'right' AS is_right
        FROM work_answers answer
        WHERE answer.person_id = ANY (${sql.param([...personIds])}::uuid[])
          AND answer.skill_id IS NOT NULL
          AND (${skillIds === null} OR answer.skill_id = ANY (${sql.param([...(skillIds ?? [])])}::uuid[]))
          AND (${until}::timestamp IS NULL OR answer.answered_at < ${until}::timestamp)
          AND answer.round = 1 AND answer.verdict IN ('right', 'wrong')
          AND answer.work_id <> ALL (${sql.param(running)}::uuid[])
        ORDER BY answer.person_id, answer.skill_id, COALESCE(answer.item_id::text, answer.question_key),
          answer.answered_at DESC, answer.id DESC
      ) asked
    ) latest
    WHERE place <= ${LAST_ANSWERS}
    GROUP BY person_id, skill_id`);

  return rows.map(({ isRight, ...row }) => ({
    ...row,
    level: findSkillLevel(isRight),
    right: isRight.filter(Boolean).length,
  }));
}
