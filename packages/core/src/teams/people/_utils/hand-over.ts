import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { inTurn } from "../../../_utils/in-turn";
import { matching } from "../../access/matching";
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

  await db
    .update(tables.teamsTrainings)
    .set({ keeperId: nextId })
    .where(eq(tables.teamsTrainings.keeperId, personId));

  // Two different people answer, so the one who's left stays the only one when they'd be the same. A column that's
  // empty is neither the same nor different to the database, so it's asked for by name.
  await db
    .update(tables.teamsTrainings)
    .set({ answererId: nextId })
    .where(
      matching.teamsTrainings({
        answererId: personId,
        ...(nextId && {
          OR: [{ otherAnswererId: { isNull: true } }, { otherAnswererId: { ne: nextId } }],
        }),
      }),
    );

  await db
    .update(tables.teamsTrainings)
    .set({ otherAnswererId: nextId })
    .where(
      matching.teamsTrainings({
        otherAnswererId: personId,
        ...(nextId && { OR: [{ answererId: { isNull: true } }, { answererId: { ne: nextId } }] }),
      }),
    );

  await db
    .update(tables.teamsTrainings)
    .set({ answererId: null })
    .where(eq(tables.teamsTrainings.answererId, personId));

  await db
    .update(tables.teamsTrainings)
    .set({ otherAnswererId: null })
    .where(eq(tables.teamsTrainings.otherAnswererId, personId));

  await db
    .update(tables.teamsAssignments)
    .set({ checkerId: nextId })
    .where(eq(tables.teamsAssignments.checkerId, personId));

  await db
    .update(tables.teamsNotes)
    .set({ toId: nextId })
    .where(
      matching.teamsNotes({
        answeredAt: { isNull: true },
        kind: { ne: "question" },
        toId: personId,
      }),
    );

  // Whoever asked picked them, and may have had a reason not to ask anybody else. They hear it and pick again.
  const asked = await db
    .update(tables.teamsNotes)
    .set({ toId: null })
    .where(matching.teamsNotes({ answeredAt: { isNull: true }, kind: "question", toId: personId }))
    .returning();

  await inTurn(asked, ({ fromId, id }) =>
    oweMessage(tx, { about: id, kind: "answer", personId: fromId }),
  );

  await db
    .update(tables.teamsPeople)
    .set({ buddyId: null, buddyUntil: null })
    .where(eq(tables.teamsPeople.buddyId, personId));

  await db
    .update(tables.teamsGroupPeople)
    .set({ leads: false })
    .where(eq(tables.teamsGroupPeople.personId, personId));

  await db
    .update(tables.teamsLinks)
    .set({ stoppedAt: now })
    .where(matching.teamsLinks({ madeById: personId, stoppedAt: { isNull: true } }));
}
