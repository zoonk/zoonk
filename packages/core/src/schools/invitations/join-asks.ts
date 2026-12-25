import { matching, sql, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { defineSchoolChange, defineSchoolRead, refuse } from "../access/define-school-capability";
import { type SchoolsDb } from "../access/in-schools";
import { giveRole, giveRoleTo } from "../roles/staff-roles";
import { readAccountsOutside } from "./read-accounts-outside";

const joinAskSchema = z.object({
  askedAt: z.iso.datetime(),
  email: z.string(),
  id: z.string(),
  /** What the account calls itself, which is all anybody here knows of them. */
  name: z.string(),
  userId: z.string(),
});

export type JoinAsk = z.output<typeof joinAskSchema>;

const MOST_SHOWN = 50;

/**
 * Asked for once a day at most, by each account at each school. Two presses at once count as one, and
 * asking again after an answer opens it again. Null when it isn't time yet.
 */
export async function keepJoinAsk(
  db: Pick<SchoolsDb, "execute">,
  { isAnswered, now, userId }: { isAnswered: boolean; now: Date; userId: string },
): Promise<string | null> {
  const before = new Date(now.getTime() - MS_PER_DAY);
  const closedAt = isAnswered ? now : null;

  const [kept] = (
    await db.execute<{ id: string }>(sql`
    INSERT INTO school_join_asks (user_id, asked_at, closed_at)
    VALUES (${userId}::uuid, ${now}::timestamp, ${closedAt}::timestamp)
    ON CONFLICT (school_id, user_id) DO UPDATE
      SET asked_at = EXCLUDED.asked_at, closed_at = EXCLUDED.closed_at, updated_at = EXCLUDED.asked_at
      WHERE school_join_asks.asked_at <= ${before}::timestamp
    RETURNING id`)
  ).rows;

  return kept?.id ?? null;
}

/** Who says they work here and waits for an answer. Whoever got in some other way since isn't in it. */
export const listJoinAsks = defineSchoolRead({
  area: "roles",
  complete: async ({ asks }, { schoolId }) => {
    const accounts = await readAccountsOutside({
      schoolId,
      userIds: asks.map(({ userId }) => userId),
    });

    return {
      asks: asks.flatMap((ask) => {
        const account = accounts.get(ask.userId);
        const name = account?.name.trim();
        return account ? [{ ...ask, email: account.email, name: name || account.email }] : [];
      }),
    };
  },
  input: z.strictObject({ schoolId: uuidSchema() }),
  name: "listJoinAsks",
  output: z.object({ asks: z.array(joinAskSchema) }),
  run: async ({ db, may }) => {
    // Only whoever could let them in has an answer to give.
    const asks = may("change", "roles")
      ? await db.query.schoolJoinAsks.findMany({
          limit: MOST_SHOWN,
          orderBy: { askedAt: "asc" },
          where: { closedAt: { isNull: true } },
        })
      : [];

    return {
      asks: asks.map(({ askedAt, id, userId }) => ({
        askedAt: askedAt.toISOString(),
        email: "",
        id,
        name: "",
        userId,
      })),
    };
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Gives whoever asked their job here and closes the question. Their invitation is what lets them in. */
export const takeInWhoAsked = defineSchoolChange({
  alsoChanges: ["people"],
  area: "roles",
  input: giveRole.input.extend({ askId: uuidSchema() }),
  name: "takeInWhoAsked",
  output: giveRole.output,
  run: async (given, { askId, ...role }) => {
    const { rowCount } = await given.db
      .update(tables.schoolJoinAsks)
      .set({ closedAt: given.now })
      .where(matching.schoolJoinAsks({ closedAt: { isNull: true }, id: askId }));

    return rowCount === 1 ? giveRoleTo(given, role) : refuse("answered");
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});

/** Somebody nobody here knows. They aren't told, and may ask again another day. */
export const closeJoinAsk = defineSchoolChange({
  area: "roles",
  input: z.strictObject({ askId: uuidSchema(), isClosed: z.boolean(), schoolId: uuidSchema() }),
  name: "closeJoinAsk",
  output: z.object({}),
  run: async ({ db, now }, { askId, isClosed }) => {
    const count =
      (
        await db
          .update(tables.schoolJoinAsks)
          .set({ closedAt: isClosed ? now : null })
          .where(
            matching.schoolJoinAsks({
              closedAt: isClosed ? { isNull: true } : { isNotNull: true },
              id: askId,
            }),
          )
      ).rowCount ?? 0;

    return count === 1
      ? { after: { isClosed }, before: { isClosed: !isClosed }, output: {} }
      : refuse("answered");
  },
  target: ({ schoolId }) => ({ school: schoolId }),
});
