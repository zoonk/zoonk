import "server-only";
import { type TransactionClient, eq, tables } from "@zoonk/db";
import { type RequirementFacts } from "../../requirements/applies-to";
import { findLawHere } from "../../requirements/company-laws";
import { isTaughtHere } from "../../requirements/course-hours";
import { type LawCard } from "../../requirements/requirement-contract";
import { findLawCard } from "../../requirements/requirements";
import { decidePlace } from "../../requirements/where";
import { systemDb } from "../access/system-db";
import { type PlacedCompany, readPlacedCompany, toRequirementFacts } from "./law-facts";
import { type OurTraining, findOurTrainings } from "./our-trainings";
import { toLawTraining } from "./to-law-training";

/** Null where nothing changes: it was for another place before too, or there's no other for this one. */
function findNext(
  card: LawCard,
  {
    before,
    facts,
    ours,
  }: { before: RequirementFacts; facts: RequirementFacts; ours: ReadonlyMap<string, OurTraining> },
): LawCard | null {
  const here = findLawHere(card, facts.place);

  if (decidePlace(card.places, before.place) === false || here.kind !== "here") {
    return null;
  }

  const isWritten = !isTaughtHere(here.card, facts) || ours.has(here.card.id);
  return here.card.id !== card.id && isWritten ? here.card : null;
}

/**
 * Once a company says where it is or moves, a law's course that was for its place becomes the one on the same
 * subject for the new one, with what was said for it. One somebody was given, or has a record of, is never
 * taken from them: its page says which one the law asks for here (`readNotForHere`).
 */
export async function pickLawsAgain(
  tx: TransactionClient,
  { before, organizationId }: { before: PlacedCompany; organizationId: string },
): Promise<void> {
  const db = systemDb(tx, organizationId);
  const company = await readPlacedCompany(db);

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

  const facts = toRequirementFacts(company);
  const isTouched = new Set(recorded.map(({ trainingId }) => trainingId));
  const known = new Set(trainings.map(({ cardId }) => cardId));

  const moves = trainings.flatMap((training) => {
    const { assignments, cardId, editions, id, state } = training;
    const card = cardId && findLawCard(cardId);

    const isTheirs =
      state === "retired" || assignments.length > 0 || editions.length > 0 || isTouched.has(id);

    const next =
      card && !isTheirs && findNext(card, { before: toRequirementFacts(before), facts, ours });

    // It's on their list already, or was: that row is the one with what they said.
    return next && !known.has(next.id) ? [{ next, training }] : [];
  });

  // Two of them may lead to the same one.
  const byCard = new Map(moves.map((move) => [move.next.id, move]));

  await Promise.all(
    [...byCard.values()].map(({ next, training }) =>
      db
        .update(tables.teamsTrainings)
        .set(toLawTraining(next, { company, ours: ours.get(next.id), said: training }))
        .where(eq(tables.teamsTrainings.id, training.id)),
    ),
  );
}
