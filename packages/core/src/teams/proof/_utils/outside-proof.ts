import "server-only";
import { type TeamsProof, type TransactionClient } from "@zoonk/db";
import { createCertificateCode } from "../../../certificates/_utils/certificate-code";
import { pickClause } from "../../../requirements/applies-to";
import { findLawCard } from "../../../requirements/requirements";
import { systemDb } from "../../access/system-db";
import { getCompanyDay } from "../../required/_utils/today";
import { toRequirementFacts } from "../../required/law-facts";
import { addDays, addMonths } from "../../work/_utils/days";
import { ROUND_AHEAD_DAYS } from "../../work/_utils/plan-works";
import { getKeepUntil, keepCard } from "../../work/_utils/write-proof";
import { giveMissing } from "../../work/give-missing";

/** Something somebody did that wasn't here, as whoever runs it says. */
export type OutsideProof = {
  doneOn: Date;
  fileName?: string | null;
  fileUrl?: string | null;
  personId: string;
  taughtBy: string | null;
  title: string;
  /** Which of the company's own it counts for. */
  trainingId: string | null;
  validUntil: Date | null;
};

type Asked = {
  confirmedBy: string;
  importId: string | null;
  now: Date;
  organizationId: string;
  proofs: readonly OutsideProof[];
  source: Extract<TeamsProof["source"], "beforeZoonk" | "elsewhere">;
};

/**
 * Keeps training from somewhere else, marked as such for good. A law's own dates say until when it's good when
 * nobody did, and whoever has it isn't asked again before a month from that day.
 */
export async function addOutsideProofs(
  tx: TransactionClient,
  { confirmedBy, importId, now, organizationId, proofs, source }: Asked,
): Promise<number> {
  const db = systemDb(tx, organizationId);

  const [company, people, trainings] = await Promise.all([
    db.teamsCompany.findFirstOrThrow(),
    db.teamsPerson.findMany({ where: { id: { in: proofs.map(({ personId }) => personId) } } }),
    db.teamsTraining.findMany({
      where: { id: { in: proofs.flatMap(({ trainingId }) => trainingId ?? []) } },
    }),
  ]);

  const facts = toRequirementFacts(company);
  const personOf = new Map(people.map((person) => [person.id, person]));

  const laws = new Map(
    await Promise.all(
      trainings.map(async ({ cardId, id }) => {
        const card = cardId ? findLawCard(cardId) : null;
        return [id, { card, hash: card && (await keepCard(db, card)) }] as const;
      }),
    ),
  );

  const rows = proofs.flatMap(({ personId, trainingId, ...proof }) => {
    const person = personOf.get(personId);
    const law = trainingId ? laws.get(trainingId) : undefined;
    const card = law?.card ?? null;
    const months = card ? pickClause(card.when.again, facts)?.months : null;

    const validUntil =
      proof.validUntil ?? (typeof months === "number" ? addMonths(proof.doneOn, months) : null);

    return person
      ? [
          {
            ...proof,
            cardHash: law?.hash ?? null,
            cardId: card?.id ?? null,
            code: createCertificateCode(),
            confirmedBy,
            importId,
            keepUntil: getKeepUntil({ card, doneOn: proof.doneOn, facts, until: validUntil }),
            personId,
            personName: person.name,
            personNumber: person.number,
            source,
            trainingId,
            validUntil,
          },
        ]
      : [];
  });

  await db.teamsProof.createMany({ data: rows });

  // What nobody opened yet leaves the list of whoever has it for longer than a month.
  const soon = addDays(getCompanyDay(company, now), ROUND_AHEAD_DAYS);

  await Promise.all(
    trainings.map(({ id }) => {
      const covered = rows
        .filter(
          ({ trainingId, validUntil }) => trainingId === id && (!validUntil || validUntil > soon),
        )
        .map(({ personId }) => personId);

      return db.teamsWork.deleteMany({
        where: {
          doneOn: null,
          kind: "training",
          personId: { in: covered },
          startedOn: null,
          trainingId: id,
        },
      });
    }),
  );

  await giveMissing(tx, { now, organizationId, personIds: rows.map(({ personId }) => personId) });
  return rows.length;
}
