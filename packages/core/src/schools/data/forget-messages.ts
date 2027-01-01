import "server-only";
import { matching, sql, tables } from "@zoonk/db";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { readAnswer } from "../messages/message-asks";
import { type Deleting, deleteBatch } from "./delete-batch";
import { forgetWhatFamiliesSaid, forgetWhatHistorySays } from "./forget-history";
import { deleteSchoolFiles, listAnswerFiles } from "./school-files";

const BATCH = 200;
/** One recording for each language a message was read aloud in, by its path. */
const voicesSchema = z.record(z.string(), z.string());

type Old = Deleting & { before: Date };
type Held = { db: SchoolsDb; heldIds: readonly string[] };

/** What was sent for these copies, and what these messages were said with. */
export async function listMessageFiles({
  deliveries,
  messages,
  schoolId,
}: {
  deliveries: readonly { answer: unknown; id: string }[];
  messages: readonly { voice: unknown }[];
  schoolId: string;
}): Promise<string[]> {
  const named = deliveries.flatMap(({ answer }) => {
    const said = readAnswer(answer);
    return said ? [...said.papers, ...(said.voice ? [said.voice] : [])] : [];
  });

  const deliveryIds = new Set(deliveries.map(({ id }) => id));

  return [
    ...new Set([
      ...named,
      ...messages.flatMap(({ voice }) => Object.values(voicesSchema.parse(voice))),
      ...(await listAnswerFiles({ deliveryIds, schoolId })),
    ]),
  ];
}

/**
 * Whole talks, once nobody wrote, answered or sent a paper in them for that long: a copy's own date moves with each. One
 * a held person wrote, got or is about stays whole.
 */
async function findOldTalks({ before, db, heldIds, schoolId }: Held & Old) {
  const rows = (
    await db.execute<{ id: string }>(sql`
    SELECT COALESCE(message.thread_id, message.id) AS id FROM school_messages AS message
    WHERE message.school_id = ${schoolId}::uuid
    GROUP BY COALESCE(message.thread_id, message.id)
    HAVING max(GREATEST(message.created_at, (
        SELECT max(delivery.updated_at) FROM message_deliveries AS delivery WHERE delivery.message_id = message.id
      ))) < ${before}::timestamp
      AND NOT bool_or(
        COALESCE(message.about_id = ANY(${sql.param([...heldIds])}::uuid[]), false)
        OR COALESCE(message.sender_id = ANY(${sql.param([...heldIds])}::uuid[]), false)
        OR EXISTS (
          SELECT 1 FROM message_deliveries AS delivery WHERE delivery.message_id = message.id
            AND (delivery.person_id = ANY(${sql.param([...heldIds])}::uuid[]) OR delivery.child_ids && ${sql.param([...heldIds])}::uuid[])
        )
      )
    LIMIT ${BATCH}`)
  ).rows;

  const ids = rows.map(({ id }) => id);

  return db.query.schoolMessages.findMany({
    columns: { id: true, voice: true },
    where: { OR: [{ id: { in: ids } }, { threadId: { in: ids } }] },
    with: { deliveries: { columns: { answer: true, id: true } } },
  });
}

/** Files go before the rows that name them, so one that couldn't be deleted is found again. */
async function forgetOldTalks(old: Held & Old): Promise<number> {
  const { db, schoolId } = old;
  const messages = await findOldTalks(old);
  const deliveries = messages.flatMap((message) => message.deliveries);

  await deleteSchoolFiles({
    paths: await listMessageFiles({ deliveries, messages, schoolId }),
    schoolId,
  });

  await db
    .delete(tables.schoolMessages)
    .where(matching.schoolMessages({ id: { in: messages.map(({ id }) => id) } }));

  return messages.length;
}

/** What a family said of an absence, and a talk nobody can go to anymore. The absence itself is attendance. */
async function forgetAroundThem({ before, db, heldIds }: Held & Old): Promise<void> {
  const notHeld = { notIn: [...heldIds] };

  await db
    .update(tables.absences)
    .set({ story: [] })
    .where(matching.absences({ day: { lt: before }, personId: notHeld }));

  await db
    .delete(tables.meetingSlots)
    .where(
      matching.meetingSlots({
        OR: [{ childId: { isNull: true } }, { childId: notHeld }],
        endsAt: { lt: before },
        teacherId: notHeld,
      }),
    );
}

/** Messages, what families answered and what they sent, once the place's time for them is over. */
export async function forgetMessages(old: Old): Promise<number> {
  const { before, ...deleting } = old;
  let count = 0;
  let found: number;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each batch is what the one before left.
    found = (await deleteBatch(deleting, (batch) => forgetOldTalks({ ...old, ...batch }))) ?? 0;
    count += found;
  } while (found > 0);

  await deleteBatch(deleting, (batch) => forgetAroundThem({ ...old, ...batch }));
  await forgetWhatHistorySays({ areas: ["messages"], before, ...deleting });
  await forgetWhatFamiliesSaid({ areas: ["attendance"], before, ...deleting });

  return count;
}
