import { type TeamsProof, foundRow } from "@zoonk/db";
import { latest } from "@zoonk/utils/calendar-day";
import { toUTCMidnight } from "@zoonk/utils/date";
import { findLawCard } from "../../../requirements/requirements";
import { type PeopleDb } from "../../access/company-db";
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
