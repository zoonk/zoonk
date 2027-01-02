import { type TeamsImport, type TeamsProof, foundRow } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
import { findLawCard } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
import { getUndoEnd } from "../../joining/_utils/dropped-list";
import { getCompanyDay } from "../../required/_utils/today";
import { readPlaceCode, toPlace } from "../../required/law-reader";
import { type KeptFor, getKeptFor } from "../../work/_utils/kept-for";

export type KeptRecord = {
  /** What it took the place of, back to the first. One goes with all of them, or a wrong one would stand again. */
  chain: TeamsProof[];
  proof: TeamsProof;
  /**
   * What holds it, by its law's card as it is today, since what we knew the day it was made isn't enough to let it
   * go. Null: no law asks for it anymore, and only then can it be deleted.
   */
  stays: KeptFor | null;
};

function listChain(proof: TeamsProof, byId: ReadonlyMap<string, TeamsProof>): TeamsProof[] {
  const before = byId.get(proof.correctsId ?? "");
  return before ? [proof, ...listChain(before, byId)] : [proof];
}

function findStays(kept: readonly KeptFor[], today: Date): KeptFor | null {
  const days = kept.flatMap(({ until }) => (until && until >= today ? [until] : []));
  const waitsFor = kept.find((one) => one.waitsFor)?.waitsFor ?? null;

  return days.length > 0 || waitsFor
    ? { until: days.length > 0 ? latest(...days) : null, waitsFor }
    : null;
}

/** The records that stand, the newest first. */
export async function readKeptRecords(
  db: PeopleDb,
  { now, personIds }: { now: Date; personIds: readonly string[] },
): Promise<KeptRecord[]> {
  const [company, proofs, people, trainings] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsProofs.findMany({
      orderBy: { doneOn: "desc" },
      where: { personId: { in: [...personIds] } },
    }),
    db.query.teamsPeople.findMany({
      columns: { id: true, leftOn: true },
      where: { id: { in: [...personIds] } },
    }),
    db.query.teamsTrainings.findMany({
      columns: { id: true, lawPlace: true },
      where: { lawPlace: { isNotNull: true } },
    }),
  ]);

  const byId = new Map(proofs.map((proof) => [proof.id, proof]));
  const replaced = new Set(proofs.map(({ correctsId }) => correctsId));
  const leftOf = new Map(people.map(({ id, leftOn }) => [id, leftOn]));
  const placeOf = new Map(trainings.map(({ id, lawPlace }) => [id, lawPlace]));
  // The database counts the day the same way, and refuses to delete one that isn't over.
  const today = toUTCMidnight(now);

  const toKept = ({ cardId, doneOn, personId, trainingId, validUntil }: TeamsProof): KeptFor => {
    const elsewhere = trainingId && placeOf.get(trainingId);

    return getKeptFor({
      card: cardId ? findLawCard(cardId) : null,
      doneOn,
      leftOn: leftOf.get(personId),
      place: elsewhere ? readPlaceCode(elsewhere) : toPlace(company),
      validUntil,
    });
  };

  return proofs
    .filter(({ id }) => !replaced.has(id))
    .map((proof) => {
      const chain = listChain(proof, byId);

      const kept = chain.flatMap((one) => [toKept(one), { until: one.keepUntil, waitsFor: null }]);
      return { chain, proof, stays: findStays(kept, today) };
    });
}

export const LIST_UNDO = ["lawAsks", "open", "over"] as const;

/**
 * A list is taken back whole or not at all. On the day it was added it always can be, since it's there for a mistake.
 * After that day, one record that stays holds all of it, and what's wrong in one is corrected like any other's.
 * The database holds each proof to the same day.
 */
export async function findListUndo(
  db: PeopleDb,
  {
    list: { appliedAt, id, undoneAt },
    now,
  }: { list: Pick<TeamsImport, "appliedAt" | "id" | "undoneAt">; now: Date },
): Promise<(typeof LIST_UNDO)[number]> {
  if (!appliedAt || undoneAt || getUndoEnd(appliedAt) <= now) {
    return "over";
  }

  const [company, proofs] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsProofs.findMany({ columns: { personId: true }, where: { importId: id } }),
  ]);

  if (Number(getCompanyDay(company, appliedAt)) === Number(getCompanyDay(company, now))) {
    return "open";
  }

  const records = await readKeptRecords(db, {
    now,
    personIds: [...new Set(proofs.map(({ personId }) => personId))],
  });

  return records.some(({ proof, stays }) => proof.importId === id && stays) ? "lawAsks" : "open";
}
