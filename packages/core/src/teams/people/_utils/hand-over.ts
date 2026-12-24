import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SystemDb } from "../../access/system-db";
import { oweMessage } from "../../messages/owe-message";

const STILL_THERE = { leftOn: null, stays: { some: { toDay: null } } } as const;

/** Who leads somebody: whoever leads a team of theirs, or whoever runs the company when nobody does. */
export async function findLeads(
  db: SystemDb,
  personId: string,
): Promise<{ id: string; name: string }[]> {
  const leads = await db.teamsPerson.findMany({
    orderBy: [{ name: "asc" }, { id: "asc" }],
    select: { id: true, name: true },
    where: {
      ...STILL_THERE,
      groups: { some: { group: { people: { some: { personId } } }, leads: true } },
      id: { not: personId },
    },
  });

  return leads.length > 0
    ? leads
    : db.teamsPerson.findMany({
        orderBy: [{ role: "asc" }, { name: "asc" }, { id: "asc" }],
        select: { id: true, name: true },
        where: { ...STILL_THERE, id: { not: personId }, role: { in: ["runs", "owns"] } },
      });
}

/**
 * What somebody kept right, answered about or checked goes to whoever leads them, and the links they made stop.
 * A question somebody asked them goes to nobody else.
 * Nobody new is anybody's buddy: that was theirs.
 */
export async function handOver(
  db: SystemDb,
  { now, personId, tx }: { now: Date; personId: string; tx: TransactionClient },
): Promise<void> {
  const [next] = await findLeads(db, personId);
  const nextId = next?.id ?? null;

  const mine = { where: { answererId: personId } };
  const other = { where: { otherAnswererId: personId } };

  await db.teamsTraining.updateMany({ data: { keeperId: nextId }, where: { keeperId: personId } });

  // Two different people answer, so the one who's left stays the only one when they'd be the same.
  await db.teamsTraining.updateMany({
    data: { answererId: nextId },
    where: { ...mine.where, NOT: { otherAnswererId: nextId } },
  });

  await db.teamsTraining.updateMany({
    data: { otherAnswererId: nextId },
    where: { ...other.where, NOT: { answererId: nextId } },
  });

  await db.teamsTraining.updateMany({ data: { answererId: null }, ...mine });
  await db.teamsTraining.updateMany({ data: { otherAnswererId: null }, ...other });

  await db.teamsAssignment.updateMany({
    data: { checkerId: nextId },
    where: { checkerId: personId },
  });

  await db.teamsNote.updateMany({
    data: { toId: nextId },
    where: { answeredAt: null, kind: { not: "question" }, toId: personId },
  });

  // Whoever asked picked them, and may have had a reason not to ask anybody else. They hear it and pick again.
  const asked = await db.teamsNote.updateManyAndReturn({
    data: { toId: null },
    where: { answeredAt: null, kind: "question", toId: personId },
  });

  await Promise.all(
    asked.map(({ fromId, id }) => oweMessage(tx, { about: id, kind: "answer", personId: fromId })),
  );

  await db.teamsPerson.updateMany({
    data: { buddyId: null, buddyUntil: null },
    where: { buddyId: personId },
  });

  await db.teamsGroupPerson.updateMany({ data: { leads: false }, where: { personId } });

  await db.teamsLink.updateMany({
    data: { stoppedAt: now },
    where: { madeById: personId, stoppedAt: null },
  });
}
