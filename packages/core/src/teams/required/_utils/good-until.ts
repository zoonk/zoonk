import { type TeamsProof, foundRow } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { type Clock, findRoundEnd, listClocks } from "../../../requirements/clocks";
import { type Reads } from "../../access/open-door";
import {
  type PlacedCompany,
  type TrackedLaw,
  findLawHeld,
  fromLawRead,
  toLawRead,
} from "../law-reader";

type Ended = Pick<TeamsProof, "doneOn" | "isEndGiven" | "lawGroup" | "lawRead" | "validUntil">;

const ROUNDS = ["everyMonths", "monthsAtFirst"] as const;

function findEnd(
  clock: Clock,
  { doneOn, round }: { doneOn: Date; round: (typeof ROUNDS)[number] },
) {
  const months = clock[round] ?? clock.everyMonths;
  const season = months === clock.everyMonths ? clock.season : null;
  return months && findRoundEnd(doneOn, { months, season });
}

/**
 * Until when a record is good for what comes next. Its paper says for good what it said the day it was made. An end
 * worked out by a law read another way, by a schedule or a state that wasn't the company's, is worked out by the one
 * that is. One somebody read off a paper stays, and so does one that came from the company's own round.
 */
export function findGoodUntil(
  proof: Ended,
  { company, training }: { company: PlacedCompany; training: TrackedLaw | null | undefined },
): Date | null {
  const { doneOn, isEndGiven, lawGroup, lawRead, validUntil } = proof;
  const law = findLawHeld(company, training);

  if (!validUntil || isEndGiven || !lawRead || !law || toLawRead(law.reader) === lawRead) {
    return validUntil;
  }

  const now = new Map(listClocks(law.card, law.reader).map((clock) => [clock.groupId, clock]));

  const found = listClocks(law.card, fromLawRead(lawRead))
    .filter(({ groupId }) => !lawGroup || groupId === lawGroup)
    .flatMap((clock) =>
      ROUNDS.filter(
        (round) => clock[round] && Number(findEnd(clock, { doneOn, round })) === Number(validUntil),
      ).map((round) => ({ clock: now.get(clock.groupId), round })),
    );

  if (found.length === 0) {
    return validUntil;
  }

  const ends = found.flatMap(
    ({ clock, round }) => (clock && findEnd(clock, { doneOn, round })) || [],
  );

  return ends.length > 0 ? earliest(...ends) : null;
}

/** The records with the end that counts for what comes next. */
export async function withGoodUntil<Proof extends Ended & Pick<TeamsProof, "trainingId">>(
  db: Reads<"teamsCompanies" | "teamsTrainings">,
  proofs: readonly Proof[],
): Promise<Proof[]> {
  const trainingIds = new Set(
    proofs.flatMap(({ lawRead, trainingId }) => (lawRead && trainingId ? [trainingId] : [])),
  );

  if (trainingIds.size === 0) {
    return [...proofs];
  }

  const [company, trainings] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
    db.query.teamsTrainings.findMany({ where: { id: { in: [...trainingIds] } } }),
  ]);

  const trainingOf = new Map(trainings.map((training) => [training.id, training]));

  return proofs.map((proof) => ({
    ...proof,
    validUntil: findGoodUntil(proof, { company, training: trainingOf.get(proof.trainingId ?? "") }),
  }));
}
