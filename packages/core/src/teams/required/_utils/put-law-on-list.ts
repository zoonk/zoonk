import "server-only";
import { type TransactionClient, eq, foundRow, tables } from "@zoonk/db";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type CompanyDb } from "../../access/company-db";
import { readPlaceCode, toPlace, toPlaceCode } from "../law-reader";
import { findOurTrainings } from "../our-trainings";
import { toLawState, toLawTraining } from "../to-law-training";

/** One that's there already stays as it is, and one the company took off comes back. */
export async function putLawOnList(
  { db, tx }: { db: CompanyDb; tx: TransactionClient },
  { card, place: code, schedule }: { card: LawCard; place?: string; schedule: string | null },
) {
  const cardId = card.id;

  const [company, ours, known] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    findOurTrainings(tx),
    db.query.teamsTrainings.findFirst({ where: { cardId } }),
  ]);

  const own = toPlace(company);
  const place = code ? readPlaceCode(code) : own;

  const picked = {
    lawPlace: toPlaceCode(place) === toPlaceCode(own) ? null : toPlaceCode(place),
    lawSchedule: schedule,
  };

  if (known?.state === "retired") {
    await db
      .update(tables.teamsTrainings)
      .set({ ...picked, state: toLawState(card, known) })
      .where(eq(tables.teamsTrainings.id, known.id));
  }

  // Pressed twice, the second one finds the first's.
  const made = await db
    .insert(tables.teamsTrainings)
    .values([{ ...toLawTraining(card, { company, ours: ours.get(cardId), place }), ...picked }])
    .onConflictDoNothing()
    .returning();

  const training = foundRow(await db.query.teamsTrainings.findFirst({ where: { cardId } }));
  return { company, isNew: made.length > 0 || known?.state === "retired", ours, training };
}
