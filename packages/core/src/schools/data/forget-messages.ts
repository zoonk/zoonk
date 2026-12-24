import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { readAnswer } from "../messages/message-asks";
import { type Deleting, deleteBatch } from "./delete-batch";
import { forgetWhatHistorySays } from "./forget-history";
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
    return [said?.file, said?.voice].filter((path) => typeof path === "string");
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

/** Whole talks, once their last word is old. One a held person wrote, got or is about stays whole. */
async function findOldTalks({ before, db, heldIds, schoolId }: Held & Old) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT COALESCE(message.thread_id, message.id) AS id FROM school_messages AS message
    WHERE message.school_id = ${schoolId}::uuid
    GROUP BY COALESCE(message.thread_id, message.id)
    HAVING max(message.created_at) < ${before}::timestamp
      AND NOT bool_or(
        COALESCE(message.about_id = ANY(${[...heldIds]}::uuid[]), false)
        OR COALESCE(message.sender_id = ANY(${[...heldIds]}::uuid[]), false)
        OR EXISTS (
          SELECT 1 FROM message_deliveries AS delivery WHERE delivery.message_id = message.id
            AND (delivery.person_id = ANY(${[...heldIds]}::uuid[]) OR delivery.child_ids && ${[...heldIds]}::uuid[])
        )
      )
    LIMIT ${BATCH}`;

  const ids = rows.map(({ id }) => id);

  return db.schoolMessage.findMany({
    select: { deliveries: { select: { answer: true, id: true } }, id: true, voice: true },
    where: { OR: [{ id: { in: ids } }, { threadId: { in: ids } }] },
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

  await db.schoolMessage.deleteMany({ where: { id: { in: messages.map(({ id }) => id) } } });
  return messages.length;
}

/** What a family said of an absence, and a talk nobody can go to anymore. The absence itself is attendance. */
async function forgetAroundThem({ before, db, heldIds }: Held & Old): Promise<void> {
  const notHeld = { notIn: [...heldIds] };

  await db.absence.updateMany({
    data: { story: [], words: null },
    where: { endsOn: { lt: before }, personId: notHeld },
  });

  await db.meetingSlot.deleteMany({
    where: {
      OR: [{ childId: null }, { childId: notHeld }],
      endsAt: { lt: before },
      teacherId: notHeld,
    },
  });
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

  return count;
}
