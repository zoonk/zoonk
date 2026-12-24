import "server-only";
import { z } from "zod";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { readAnswer } from "../messages/message-asks";
import { forgetWhatHistorySays } from "./forget-history";
import { deleteSchoolFiles } from "./school-files";

const BATCH = 200;
/** One recording for each language a message was read aloud in, by its path. */
const voicesSchema = z.record(z.string(), z.string());

type Old = {
  /** Only talks about these students. Null for every talk. */
  aboutIds?: readonly string[] | null;
  before: Date;
  heldIds: readonly string[];
  schoolId: string;
};

/** Whole talks, once their last word is old. One a held person wrote, got or is about stays whole. */
async function findOldTalks(db: SchoolsDb, { aboutIds = null, before, heldIds, schoolId }: Old) {
  const rows = await db.$queryRaw<{ id: string }[]>`
    SELECT COALESCE(message.thread_id, message.id) AS id FROM school_messages AS message
    WHERE message.school_id = ${schoolId}::uuid
    GROUP BY COALESCE(message.thread_id, message.id)
    HAVING max(message.created_at) < ${before}::timestamp
      AND (${aboutIds === null} OR bool_or(COALESCE(message.about_id = ANY(${[...(aboutIds ?? [])]}::uuid[]), false)))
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
    select: { deliveries: { select: { answer: true } }, id: true, voice: true },
    where: { OR: [{ id: { in: ids } }, { threadId: { in: ids } }] },
  });
}

type Found = Awaited<ReturnType<typeof findOldTalks>>;

function listFiles(messages: Found): string[] {
  return messages.flatMap(({ deliveries, voice }) => [
    ...Object.values(voicesSchema.parse(voice)),
    ...deliveries.flatMap(({ answer }) => {
      const said = readAnswer(answer);
      return [said?.file, said?.voice].filter((path) => typeof path === "string");
    }),
  ]);
}

/** What a family said of an absence, and a talk nobody can go to anymore. The absence itself is attendance. */
async function forgetAroundThem(db: SchoolsDb, { aboutIds, before, heldIds }: Old): Promise<void> {
  const notHeld = { notIn: [...heldIds] };
  const whose = aboutIds ? { in: [...aboutIds] } : notHeld;

  await db.absence.updateMany({
    data: { story: [], words: null },
    where: { endsOn: { lt: before }, personId: whose },
  });

  await db.meetingSlot.deleteMany({
    where: {
      OR: [...(aboutIds ? [] : [{ childId: null }]), { childId: whose }],
      endsAt: { lt: before },
      teacherId: notHeld,
    },
  });
}

/** Messages, what families answered and what they sent, once the place's time for them is over. */
export async function forgetMessages(old: Old): Promise<number> {
  const { aboutIds, before, heldIds, schoolId } = old;
  let count = 0;
  let found: Found;

  do {
    // oxlint-disable-next-line no-await-in-loop -- Each batch is what the one before left.
    found = (await workInSchool(schoolId, ({ db }) => findOldTalks(db, old))) ?? [];
    const ids = found.map(({ id }) => id);

    // oxlint-disable-next-line no-await-in-loop -- Files go before the rows that name them.
    await deleteSchoolFiles({ paths: listFiles(found), schoolId });

    // oxlint-disable-next-line no-await-in-loop -- Then the rows.
    await workInSchool(schoolId, ({ db }) =>
      db.schoolMessage.deleteMany({ where: { id: { in: ids } } }),
    );

    count += ids.length;
  } while (found.length > 0);

  await workInSchool(schoolId, ({ db }) => forgetAroundThem(db, old));

  await forgetWhatHistorySays({
    areas: ["messages"],
    before,
    heldIds,
    personIds: aboutIds ?? undefined,
    schoolId,
  });

  return count;
}
