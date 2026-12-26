import "server-only";
import { type TeamsProof, type TransactionClient, tables } from "@zoonk/db";
import { addDays, addMonths } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { ROWS_A_WRITE, inTurn } from "../../../_utils/in-turn";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { getClock, getSoonestClock } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { findLawCard } from "../../../requirements/requirements";
import { systemDb } from "../../access/system-db";
import { refuse } from "../../access/teams-answer";
import { getCompanyDay, getLastDayReached } from "../../required/_utils/today";
import { readPlacedCompany, toPersonFacts, toRequirementFacts } from "../../required/law-facts";
import { dropUnbegun } from "../../work/_utils/drop-unbegun";
import { lockPeople } from "../../work/_utils/lock-people";
import { ROUND_AHEAD_DAYS } from "../../work/_utils/plan-works";
import { getKeepUntil, keepCard } from "../../work/_utils/write-proof";
import { giveMissing } from "../../work/give-missing";

type OutsideProof = {
  /** One kept by its own name, which this one stands for once it counts for a training. */
  correctsId?: string;
  doneOn: Date;
  fileName?: string | null;
  fileUrl?: string | null;
  importId?: string | null;
  personId: string;
  taughtBy: string | null;
  title: string;
  trainingId: string | null;
  validUntil: Date | null;
  why?: string;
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
 * Marked as from somewhere else for good. A law's own dates say until when it's good when nobody did, and
 * whoever has it isn't asked again before a month from that day.
 */
export async function addOutsideProofs(
  tx: TransactionClient,
  { confirmedBy, importId, now, organizationId, proofs, source }: Asked,
): Promise<number> {
  const db = systemDb(tx, organizationId);

  const personIds = proofs.map(({ personId }) => personId);
  const trainingIds = proofs.flatMap(({ trainingId }) => trainingId ?? []);

  const [company, people, trainings, works] = await Promise.all([
    readPlacedCompany(db),
    db.query.teamsPeople.findMany({
      where: { id: { in: [...personIds] } },
      with: { groups: { columns: { leads: true } } },
    }),
    db.query.teamsTrainings.findMany({ where: { id: { in: [...trainingIds] } } }),
    db.query.teamsWorks.findMany({
      columns: { lawGroup: true, personId: true, trainingId: true },
      where: { personId: { in: [...personIds] }, trainingId: { in: [...trainingIds] } },
      with: { assignment: { columns: { lawGroup: true } } },
    }),
  ]);

  const today = getCompanyDay(company, now);
  const facts = toRequirementFacts(company);
  const personOf = new Map(people.map((person) => [person.id, person]));

  const isAhead = ({ doneOn, personId }: OutsideProof) => {
    const person = personOf.get(personId);
    return person !== undefined && doneOn > getLastDayReached({ company, now, person });
  };

  if (proofs.some((proof) => isAhead(proof))) {
    return refuse("notYet");
  }

  const laws = new Map(
    await Promise.all(
      trainings.map(async ({ cardId, id }) => {
        const card = cardId ? findLawCard(cardId) : null;
        return [id, { card, hash: card && (await keepCard(db, card)) }] as const;
      }),
    ),
  );

  /** By the group somebody said they're in. With none said, by the soonest of them all. */
  const goodFor = (card: LawCard, person: (typeof people)[number], trainingId: string) => {
    const theirs = works
      .filter((work) => work.personId === person.id && work.trainingId === trainingId)
      .flatMap(({ assignment, lawGroup }) => lawGroup ?? assignment.lawGroup ?? []);

    const leads = person.groups.some((group) => group.leads);

    const clocks =
      theirs.length > 0
        ? theirs.map((lawGroup) =>
            getClock(card, toPersonFacts(company, { card, lawGroup, leads })),
          )
        : [getSoonestClock(card, facts)];

    const months = clocks.flatMap((clock) => clock.monthsAtFirst ?? clock.everyMonths ?? []);
    return months.length > 0 ? Math.min(...months) : null;
  };

  const rows = proofs.flatMap(({ personId, trainingId, ...proof }) => {
    const person = personOf.get(personId);
    const law = trainingId ? laws.get(trainingId) : undefined;
    const card = law?.card ?? null;
    const months = card && person && trainingId ? goodFor(card, person, trainingId) : null;
    const validUntil = proof.validUntil ?? (months ? addMonths(proof.doneOn, months) : null);

    return person
      ? [
          {
            ...proof,
            cardHash: law?.hash ?? null,
            cardId: card?.id ?? null,
            code: createRandomCode(CERTIFICATE_CODE_LENGTH),
            confirmedBy,
            importId: proof.importId ?? importId,
            isEndGiven: proof.validUntil !== null,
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

  await inTurn(chunk(rows, ROWS_A_WRITE), (some) => db.insert(tables.teamsProofs).values(some));

  const kept = rows.map(({ personId }) => personId);
  await lockPeople(tx, { organizationId, personIds: kept });

  // What nobody opened yet leaves the list of whoever has it for longer than a month.
  const soon = addDays(today, ROUND_AHEAD_DAYS);

  await Promise.all(
    trainings.map(({ id }) => {
      const covered = rows
        .filter(
          ({ trainingId, validUntil }) => trainingId === id && (!validUntil || validUntil > soon),
        )
        .map(({ personId }) => personId);

      return dropUnbegun(db, { personIds: covered, trainingId: id });
    }),
  );

  await giveMissing(tx, { now, organizationId, personIds: kept });
  return rows.length;
}
