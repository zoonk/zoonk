import "server-only";
import { eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { type SchoolsDb } from "../access/in-schools";
import { workInSchool } from "../access/work-in-school";
import { forgetDeliveryHistory } from "./forget-history";
import { listMessageFiles } from "./forget-messages";
import { deleteSchoolFiles } from "./school-files";

type Whose = {
  /** Adults somebody asked us to keep the records of. */
  heldIds: readonly string[];
  /** The student, by every record they have. */
  ids: readonly string[];
};

const COPY = {
  columns: { answer: true, childIds: true, id: true, messageId: true, personId: true },
} as const;

function findAbout(db: SchoolsDb, { ids }: Whose) {
  return db.query.schoolMessages.findMany({
    columns: { id: true, senderId: true, voice: true },
    where: { aboutId: { in: [...ids] } },
    with: { deliveries: COPY, replies: { columns: { id: true } } },
  });
}

type About = Awaited<ReturnType<typeof findAbout>>[number];

/** The other children it was for too, such as a brother here: their family's words stay theirs. */
function listOthers({ childIds }: { childIds: string[] }, { ids }: Whose): string[] {
  return childIds.filter((id) => !ids.includes(id));
}

function isHeld({ deliveries, senderId }: About, { heldIds }: Whose): boolean {
  return [
    senderId,
    ...deliveries.flatMap(({ childIds, personId }) => [personId, ...childIds]),
  ].some((id) => id !== null && heldIds.includes(id));
}

/** Whole messages only when they were about this student alone, and nobody else's answer hangs from them. */
function pickWhole(about: readonly About[], whose: Whose): About[] {
  const alone = about.filter(
    (message) =>
      !isHeld(message, whose) &&
      message.deliveries.every((copy) => listOthers(copy, whose).length === 0),
  );

  const aloneIds = new Set(alone.map(({ id }) => id));
  return alone.filter(({ replies }) => replies.every(({ id }) => aloneIds.has(id)));
}

/** What one student and nobody else is in: messages about them, and their family's copies of the others. */
async function findTheirs(db: SchoolsDb, whose: Whose) {
  const { heldIds, ids } = whose;
  const about = await findAbout(db, whose);
  const messages = pickWhole(about, whose);
  const messageIds = new Set(messages.map(({ id }) => id));

  const notHeld = { notIn: [...heldIds] };

  const copies = await db.query.messageDeliveries.findMany({
    ...COPY,
    where: {
      AND: [{ OR: [{ childIds: { arrayOverlaps: [...ids] } }, { personId: { in: [...ids] } }] }],
      message: { OR: [{ senderId: { isNull: true } }, { senderId: notHeld }] },
      personId: notHeld,
    },
  });

  const loose = copies.filter(
    (copy) => !messageIds.has(copy.messageId) && listOthers(copy, whose).length === 0,
  );

  return { deliveries: [...messages.flatMap(({ deliveries }) => deliveries), ...loose], messages };
}

/** What a brother or a sister was in too stays, and is only about them from now on. What's held stays as it is. */
async function leaveToOthers(db: SchoolsDb, whose: Whose): Promise<void> {
  const ids = [...whose.ids];
  const heldIds = [...whose.heldIds];
  const about = await findAbout(db, whose);

  for (const { deliveries, id } of about.filter((message) => !isHeld(message, whose))) {
    const [aboutId] = deliveries.flatMap((copy) => listOthers(copy, whose));

    if (aboutId) {
      foundRow(
        // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
        await db
          .update(tables.schoolMessages)
          .set({ aboutId })
          .where(eq(tables.schoolMessages.id, id))
          .returning({ id: tables.schoolMessages.id }),
      );
    }
  }

  await db.execute(sql`
    UPDATE message_deliveries AS copy SET child_ids = ARRAY(
      SELECT child FROM unnest(copy.child_ids) WITH ORDINALITY AS had(child, place)
      WHERE child <> ALL(${sql.param(ids)}::uuid[]) ORDER BY place
    )
    FROM school_messages AS message
    WHERE message.id = copy.message_id AND copy.child_ids && ${sql.param(ids)}::uuid[]
      AND NOT copy.child_ids <@ ${sql.param(ids)}::uuid[] AND NOT copy.child_ids && ${sql.param(heldIds)}::uuid[]
      AND copy.person_id <> ALL(${sql.param(heldIds)}::uuid[])
      AND NOT COALESCE(message.sender_id = ANY(${sql.param(heldIds)}::uuid[]), false)`);
}

/**
 * Everything a school and a family said to each other about one student. A message to a whole class stays,
 * without this family's copy and what they answered.
 */
export async function forgetChildMessages({
  schoolId,
  ...whose
}: Whose & { schoolId: string }): Promise<void> {
  const found = await workInSchool(schoolId, ({ db }) => findTheirs(db, whose));

  if (!found) {
    return;
  }

  const { deliveries, messages } = found;
  const deliveryIds = deliveries.map(({ id }) => id);

  // Files and history before the rows that find them.
  await deleteSchoolFiles({
    paths: await listMessageFiles({ deliveries, messages, schoolId }),
    schoolId,
  });

  await forgetDeliveryHistory({ deliveryIds, schoolId });

  await workInSchool(schoolId, async ({ db }) => {
    await db
      .delete(tables.schoolMessages)
      .where(matching.schoolMessages({ id: { in: messages.map(({ id }) => id) } }));

    await db
      .delete(tables.messageDeliveries)
      .where(matching.messageDeliveries({ id: { in: deliveryIds } }));

    await leaveToOthers(db, whose);
  });
}
