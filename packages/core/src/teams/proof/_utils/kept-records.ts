import { type TeamsProof } from "@zoonk/db";
import { toUTCMidnight } from "@zoonk/utils/date";
import { type PeopleDb } from "../../access/company-db";
import { readPlacedCompany } from "../../required/law-facts";
import { getAskedUntil } from "./law-still-asks";

export type KeptRecord = {
  /** The last day a law may still ask for it. Null: none does, or not anymore. */
  askedUntil: Date | null;
  /** What it took the place of, back to the first. One goes with all of them, or a wrong one would stand again. */
  chain: TeamsProof[];
  proof: TeamsProof;
};

function listChain(proof: TeamsProof, byId: ReadonlyMap<string, TeamsProof>): TeamsProof[] {
  const before = byId.get(proof.correctsId ?? "");
  return before ? [proof, ...listChain(before, byId)] : [proof];
}

/** The records that stand, the newest first. */
export async function readKeptRecords(
  db: PeopleDb,
  { now, personIds }: { now: Date; personIds: readonly string[] },
): Promise<KeptRecord[]> {
  const [company, proofs, people] = await Promise.all([
    readPlacedCompany(db),
    db.query.teamsProofs.findMany({
      orderBy: { doneOn: "desc" },
      where: { personId: { in: [...personIds] } },
    }),
    db.query.teamsPeople.findMany({
      columns: { id: true, leftOn: true, place: true },
      where: { id: { in: [...personIds] } },
    }),
  ]);

  const byId = new Map(proofs.map((proof) => [proof.id, proof]));
  const replaced = new Set(proofs.map(({ correctsId }) => correctsId));
  const personOf = new Map(people.map((person) => [person.id, person]));
  // The database counts the day the same way, and refuses to delete one that isn't over.
  const today = toUTCMidnight(now);

  return proofs
    .filter(({ id }) => !replaced.has(id))
    .map((proof) => {
      const chain = listChain(proof, byId);

      const days = chain.flatMap((one) => {
        const { leftOn = null, place: workplace = null } = personOf.get(one.personId) ?? {};
        const day = getAskedUntil(one, { company, leftOn, workplace });
        return day && day >= today ? [Number(day)] : [];
      });

      return { askedUntil: days.length > 0 ? new Date(Math.max(...days)) : null, chain, proof };
    });
}
