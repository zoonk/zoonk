import "server-only";
import { sql } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { type SchoolFacts } from "../access/school-facts";
import { listRecords } from "../people/person-ids";
import { listUncountedTries } from "../tests/list-uncounted-tries";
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
export function listToLearn<Standing extends SkillStanding>(
  standings: readonly Standing[],
): Standing[] {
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
 * Each student's last four answers on each skill, whatever asked it, a lesson, practice, cards or a test, and whichever
 * of their records it's under. Only a first try counts, since the next one comes after they saw what was wrong, and of a
 * test only the last time they took it. A question is counted once, by its newest answer, because a lesson's own is in
 * the bank too and a practice after it asks the same thing. What a test this person may not read yet asked isn't here.
 *
 * Nothing of this is stored. Each student and skill is looked up by itself, since row security hides from the planner
 * how few rows are a school's: a class of 40 and the twelve skills of a subject take 30 ms, and a whole year with forty
 * answers on each of sixty skills 140.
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

  const records = await listRecords(db, [...new Set(personIds)]);
  const recordIds = records.map(({ id }) => id);

  const uncounted = await listUncountedTries({
    db,
    now,
    school,
    teaches,
    until,
    where: { works: { personId: { in: recordIds } } },
  });

  const met =
    skillIds === null
      ? sql`LATERAL (
          SELECT DISTINCT skill_id AS id FROM work_answers
          WHERE person_id = ANY (person.record_ids) AND skill_id IS NOT NULL OFFSET 0
        )`
      : sql`unnest(${sql.param([...new Set(skillIds)])}::uuid[])`;

  const { rows } = await db.execute<
    Omit<SkillStanding, "level" | "right"> & { isRight: boolean[] }
  >(sql`
    SELECT person.id AS "personId", skill.id AS "skillId", max(answered_at) AS "answeredAt",
      array_agg(latest.id ORDER BY nth) AS "answerIds", array_agg(is_right ORDER BY nth) AS "isRight"
    FROM (
        SELECT own.person_id AS id, array_agg(own.id) AS record_ids
        FROM unnest(
          ${sql.param(recordIds)}::uuid[],
          ${sql.param(records.map(({ personId }) => personId))}::uuid[]
        ) AS own(id, person_id)
        GROUP BY own.person_id
      ) person
      CROSS JOIN ${met} AS skill(id)
      CROSS JOIN LATERAL (
        SELECT *, row_number() OVER (ORDER BY answered_at DESC, id DESC) AS nth
        FROM (
          SELECT DISTINCT ON (COALESCE(item_id::text, question_key))
            id, answered_at, verdict = 'right' AS is_right
          FROM work_answers
          WHERE person_id = ANY (person.record_ids) AND skill_id = skill.id
            AND round = 1 AND verdict IN ('right', 'wrong')
            AND (${until}::timestamp IS NULL OR answered_at < ${until}::timestamp)
            AND work_id <> ALL (${sql.param(uncounted)}::uuid[])
          ORDER BY COALESCE(item_id::text, question_key), answered_at DESC, id DESC
        ) asked
      ) latest
    WHERE nth <= ${LAST_ANSWERS}
    GROUP BY person.id, skill.id`);

  return rows.map(({ isRight, ...row }) => ({
    ...row,
    level: findSkillLevel(isRight),
    right: isRight.filter(Boolean).length,
  }));
}
