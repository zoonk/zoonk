import "server-only";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { isTaughtHere } from "../../requirements/course-hours";
import { findLawHere, isLawIn } from "../../requirements/laws-here";
import { type LawCard } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { type Place } from "../../requirements/where";
import { systemDb } from "../access/system-db";
import { followMove } from "./_utils/follow-law";
import { type PlacedCompany, toPlace } from "./law-reader";
import { type OurTraining, findOurTrainings } from "./our-trainings";
import { toLawTraining } from "./to-law-training";

/** Null where nothing changes: it was for another place before too, or there's no other for this one. */
function findNext(
  card: LawCard,
  { before, now, ours }: { before: Place; now: Place; ours: ReadonlyMap<string, OurTraining> },
): LawCard | null {
  const here = findLawHere(card, now);

  if (!isLawIn(card, before) || here.kind !== "here") {
    return null;
  }

  const isWritten = !isTaughtHere(here.card, { place: now }) || ours.has(here.card.id);
  return here.card.id !== card.id && isWritten ? here.card : null;
}

/**
 * Once a company says where it is or moves, a law's course that was for its place becomes the one on the same
 * subject for the new one, with what was said for it. One somebody was given, or has a record of, is never
 * taken from them: its page says which one the law asks for here (`readNotForHere`). One that holds in both places goes
 * by the dates it has in the new one.
 */
export async function pickLawsAgain(
  tx: TransactionClient,
  {
    before,
    now,
    organizationId,
    userId,
  }: { before: PlacedCompany; now: Date; organizationId: string; userId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const company = await db.query.teamsCompanies.findFirst().then(foundRow);

  if (company.country === before.country && company.region === before.region) {
    return;
  }

  const [trainings, ours] = await Promise.all([
    db.query.teamsTrainings.findMany({
      orderBy: { createdAt: "asc" },
      where: { cardId: { isNotNull: true } },
      with: { assignments: { columns: { id: true } }, editions: { columns: { id: true } } },
    }),
    findOurTrainings(tx),
  ]);

  const recorded = await db.query.teamsProofs.findMany({
    columns: { trainingId: true },
    where: { trainingId: { in: trainings.map(({ id }) => id) } },
  });

  const isTouched = new Set(recorded.map(({ trainingId }) => trainingId));
  const known = new Set(trainings.map(({ cardId }) => cardId));

  const moves = trainings.flatMap((training) => {
    const { assignments, cardId, editions, id, lawPlace, state } = training;
    const card = cardId && findLawCard(cardId);

    const isTheirs =
      state === "retired" ||
      lawPlace !== null ||
      assignments.length > 0 ||
      editions.length > 0 ||
      isTouched.has(id);

    const next =
      card && !isTheirs && findNext(card, { before: toPlace(before), now: toPlace(company), ours });

    // It's on their list already, or was: that row is the one with what they said.
    return next && !known.has(next.id) ? [{ next, training }] : [];
  });

  // Two of them may lead to the same one.
  const byCard = new Map(moves.map((move) => [move.next.id, move]));

  await Promise.all(
    [...byCard.values()].map(({ next, training }) =>
      db
        .update(tables.teamsTrainings)
        .set(
          toLawTraining(next, {
            company,
            ours: ours.get(next.id),
            place: toPlace(company),
            said: training,
          }),
        )
        .where(eq(tables.teamsTrainings.id, training.id)),
    ),
  );

  await followMove(tx, { before, company, now, organizationId, userId });
}
