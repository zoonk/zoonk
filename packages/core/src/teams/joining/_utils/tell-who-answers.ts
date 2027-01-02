import "server-only";
import { type TransactionClient, tables } from "@zoonk/db";
import { MS_PER_HOUR } from "@zoonk/utils/date";
import { inTurn } from "../../../_utils/in-turn";
import { matching } from "../../access/matching";
import { type SystemDb, systemDb } from "../../access/system-db";
import { WAITS, oweMessages, sendSoon } from "../../messages/owe-message";
import { findWhoAnswers } from "./people-who-answer";

const KIND = "asked";

/**
 * Whoever has a message on its way hears of this person in it, since it names everybody who waits when it leaves. The
 * write waits for one that's leaving now, whose names were read already.
 */
async function findOnTheirWay(client: SystemDb, personIds: string[], now: Date) {
  const owed = await client
    .update(tables.teamsMessages)
    .set({ updatedAt: now })
    .where(matching.teamsMessages({ ...WAITS, kind: KIND, personId: { in: personIds } }))
    .returning();

  return new Set(owed.map(({ personId }) => personId));
}

/**
 * Somebody is at the door, so whoever can let them in hears it now, at any hour. Whoever asks within an hour of that
 * waits for the next message, which names them all: forty people opening one link never send forty.
 */
export async function tellWhoAnswers(
  tx: TransactionClient,
  {
    groupId,
    now,
    organizationId,
    userId,
  }: { groupId: string | null; now: Date; organizationId: string; userId: string },
): Promise<void> {
  const client = systemDb(tx, organizationId);
  const personIds = await findWhoAnswers(client, groupId);

  if (personIds.length === 0) {
    return;
  }

  const onTheirWay = await findOnTheirWay(client, personIds, now);

  const anHourAgo = new Date(now.getTime() - MS_PER_HOUR);

  const sent = await client.query.teamsMessages.findMany({
    columns: { claimedAt: true, personId: true, sentAt: true },
    where: {
      OR: [{ claimedAt: { gt: anHourAgo } }, { sentAt: { gt: anHourAgo } }],
      kind: KIND,
      personId: { in: personIds },
    },
  });

  const lastTo = (personId: string) =>
    Math.max(
      ...sent.flatMap((one) =>
        one.personId === personId ? [Number(one.sentAt ?? one.claimedAt)] : [],
      ),
    );

  const due = personIds
    .filter((personId) => !onTheirWay.has(personId))
    .map((personId) => ({
      moment: Math.max(now.getTime(), lastTo(personId) + MS_PER_HOUR),
      personId,
    }));

  await inTurn(
    Map.groupBy(due, ({ moment }) => moment),
    ([moment, people]) => {
      const notBefore = new Date(moment);

      return oweMessages(tx, {
        about: notBefore.toISOString(),
        kind: KIND,
        notBefore,
        personIds: people.map(({ personId }) => personId),
      });
    },
  );

  if (due.some(({ moment }) => moment <= now.getTime())) {
    await sendSoon(tx, { organizationId, userId });
  }
}
