import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { type SystemDb } from "../../access/system-db";
import { oweMessage } from "../../messages/owe-message";
import { findLeadsOf } from "./find-leads";

/**
 * What somebody kept right, answered about or checked goes to whoever leads them, and the links they made stop.
 * A question somebody asked them goes to nobody else.
 * Nobody new is anybody's buddy: that was theirs.
 */
export async function handOver(
  db: SystemDb,
  { now, personId, tx }: { now: Date; personId: string; tx: TransactionClient },
): Promise<void> {
  const leads = await findLeadsOf(db, [personId]);
  const [next] = leads.get(personId) ?? [];
  const nextId = next?.id ?? null;

  const mine = { where: { answererId: personId } };
  const other = { where: { otherAnswererId: personId } };

  await db.teamsTraining.updateMany({ data: { keeperId: nextId }, where: { keeperId: personId } });

  // Two different people answer, so the one who's left stays the only one when they'd be the same. A column that's
  // empty is neither the same nor different to the database, so it's asked for by name.
  await db.teamsTraining.updateMany({
    data: { answererId: nextId },
    where: { ...mine.where, OR: [{ otherAnswererId: null }, { otherAnswererId: { not: nextId } }] },
  });

  await db.teamsTraining.updateMany({
    data: { otherAnswererId: nextId },
    where: { ...other.where, OR: [{ answererId: null }, { answererId: { not: nextId } }] },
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
