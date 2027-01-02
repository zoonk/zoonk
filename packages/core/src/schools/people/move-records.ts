import "server-only";
import { sql } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";

/**
 * What there is about a student: the column that says who, and what two rows of one student can't share, such as the same
 * adult. How a student logs in is their record's own, and isn't here.
 * @lintignore Only a test reads it from outside, to find a table that's on no list.
 */
export const ABOUT_STUDENT = [
  { once: ["day"], table: "absences", who: "person_id" },
  { once: ["why", "closed_at", "next_step"], table: "concerns", who: "person_id" },
  { once: ["adult_id"], table: "guardians", who: "child_id" },
  { once: [], table: "meeting_slots", who: "child_id" },
  { once: [], table: "person_notes", who: "person_id" },
  { once: [], table: "school_messages", who: "about_id" },
  { once: ["person_id", "role", "ends_at"], table: "school_roles", who: "student_id" },
  // Where they are in a language, and the words they learned, each with the day it comes back.
  { once: ["course_id"], table: "student_courses", who: "person_id" },
  { once: ["word_id"], table: "student_words", who: "person_id" },
] as const;

const idsSchema = z.array(uuidSchema());

export const movedSchema = z.object({
  /** Copies of messages that named both, and now name the one that was kept. */
  copiesOfBoth: idsSchema,
  copiesOfOther: idsSchema,
  /** By table. */
  rows: z.record(z.string(), idsSchema),
});

export type Moved = z.output<typeof movedSchema>;

type Row = { id: string };

/** Gives a student what was written on another record of theirs. What they have already, such as the same adult, stays there. */
export async function moveRecords(
  db: SchoolsDb,
  { from, to }: { from: string; to: string },
): Promise<Moved> {
  const rows: Moved["rows"] = {};

  for (const { once, table, who } of ABOUT_STUDENT) {
    const same = once.map(
      (column) =>
        sql`AND has.${sql.identifier(column)} IS NOT DISTINCT FROM given.${sql.identifier(column)}`,
    );

    const isNew =
      once.length > 0
        ? sql`AND NOT EXISTS (SELECT FROM ${sql.identifier(table)} has
            WHERE has.${sql.identifier(who)} = ${to}::uuid ${sql.join(same, sql` `)})`
        : sql``;

    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    const moved = await db.execute<Row>(sql`
      UPDATE ${sql.identifier(table)} given SET ${sql.identifier(who)} = ${to}::uuid
      WHERE given.${sql.identifier(who)} = ${from}::uuid ${isNew} RETURNING given.id`);

    rows[table] = moved.rows.map(({ id }) => id);
  }

  const both = await db.execute<Row>(sql`
    UPDATE message_deliveries SET child_ids = array_remove(child_ids, ${from}::uuid)
    WHERE child_ids @> ARRAY[${from}, ${to}]::uuid[] RETURNING id`);

  const other = await db.execute<Row>(sql`
    UPDATE message_deliveries SET child_ids = array_replace(child_ids, ${from}::uuid, ${to}::uuid)
    WHERE ${from}::uuid = ANY(child_ids) RETURNING id`);

  return {
    copiesOfBoth: both.rows.map(({ id }) => id),
    copiesOfOther: other.rows.map(({ id }) => id),
    rows,
  };
}

/** Takes back what `moveRecords` gave, as it is now: what an adult may do stays how somebody left it since. */
export async function takeRecordsBack(
  db: SchoolsDb,
  { from, moved, to }: { from: string; moved: Moved; to: string },
): Promise<void> {
  for (const { table, who } of ABOUT_STUDENT) {
    // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
    await db.execute(sql`
      UPDATE ${sql.identifier(table)} SET ${sql.identifier(who)} = ${to}::uuid
      WHERE ${sql.identifier(who)} = ${from}::uuid
        AND id = ANY(${sql.param(moved.rows[table] ?? [])}::uuid[])`);
  }

  await db.execute(sql`
    UPDATE message_deliveries SET child_ids = array_append(child_ids, ${to}::uuid)
    WHERE id = ANY(${sql.param(moved.copiesOfBoth)}::uuid[])`);

  await db.execute(sql`
    UPDATE message_deliveries SET child_ids = array_replace(child_ids, ${from}::uuid, ${to}::uuid)
    WHERE id = ANY(${sql.param(moved.copiesOfOther)}::uuid[])`);
}
