import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { getStartOfLocalDay } from "@zoonk/utils/time-zone";
import { type SystemDb } from "../access/system-db";
import { type MessageGiven } from "../messages/message-facts";
import { oweMessage, oweMessages } from "../messages/owe-message";
import { readToday } from "../people/_utils/read-today";
import { listKept } from "./list-kept";

/** One a day at most: on their last day, or as they're taken out. */
const LEFT = { about: "left", kind: "left" } as const;

/** `hasLeft`: the company's own pages are closed to them already. */
export type LeftFacts = { certificates: number; hasLeft: boolean };

/** An hour later at any hour, since it's their own by then, and a press by mistake is taken back sooner. */
export function tellWhoLeft(
  tx: TransactionClient,
  { now, people }: { now: Date; people: readonly { id: string; userId: string | null }[] },
): Promise<void> {
  return oweMessages(tx, {
    ...LEFT,
    atAnyHour: true,
    notBefore: new Date(now.getTime() + MS_PER_HOUR),
    personIds: people.flatMap(({ id, userId }) => (userId ? [id] : [])),
  });
}

/** In the morning of a last day somebody set. Moved since, it finds nothing to say. */
export function tellOnLastDay(
  tx: TransactionClient,
  given: { leavesOn: Date; now: Date; personId: string; timeZone: string },
): Promise<void> {
  const { leavesOn, now, personId, timeZone } = given;
  const morning = getStartOfLocalDay({ localDate: leavesOn, timeZone });
  return oweMessage(tx, { ...LEFT, notBefore: morning > now ? morning : now, personId });
}

/** Null for whoever stays after all, or has nothing there to save. */
export async function readLeft({
  db,
  now,
  person: { userId },
}: MessageGiven<SystemDb>): Promise<LeftFacts | null> {
  if (!userId) {
    return null;
  }

  const { today } = await readToday(db, now);

  const [rows, here] = await Promise.all([
    db.query.teamsPeople.findMany({ columns: { id: true }, where: { userId } }),
    db.query.teamsPeople.findMany({
      columns: { leavesOn: true },
      where: { leftOn: { isNull: true }, userId },
    }),
  ]);

  const proofs = await db.query.teamsProofs.findMany({
    where: { personId: { in: rows.map(({ id }) => id) } },
  });

  const certificates = listKept(proofs).length;
  const isStaying = here.some(({ leavesOn }) => !leavesOn || leavesOn > today);

  return isStaying || certificates === 0 ? null : { certificates, hasLeft: here.length === 0 };
}
