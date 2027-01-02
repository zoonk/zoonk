import "server-only";
import { type TeamsProof, type TransactionClient, foundRow, tables } from "@zoonk/db";
import { addDays, earliest } from "@zoonk/utils/calendar-day";
import { chunk } from "@zoonk/utils/chunk";
import { normalizeString } from "@zoonk/utils/string";
import { ROWS_A_WRITE, inTurn } from "../../../_utils/in-turn";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { getClock } from "../../../requirements/clocks";
import { type SystemDb, systemDb } from "../../access/system-db";
import { refuse } from "../../access/teams-answer";
import { findEveryRow } from "../../people/_utils/every-row";
import { getCompanyDay, getLastDayReached } from "../../required/_utils/today";
import { findLaw, findLawEnd, toPersonReader, toPlace } from "../../required/law-reader";
import { dropUnbegun } from "../../work/_utils/drop-unbegun";
import { isFirstClass } from "../../work/_utils/first-class";
import { getKeptFor } from "../../work/_utils/kept-for";
import { writeLaw } from "../../work/_utils/kept-law";
import { lockPeople } from "../../work/_utils/lock-people";
import { ROUND_AHEAD_DAYS } from "../../work/_utils/plan-works";
import { giveMissing } from "../../work/give-missing";
import { keepText } from "../../work/texts";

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

function toKey({
  doneOn,
  personId,
  title,
  trainingId,
}: Pick<OutsideProof, "doneOn" | "personId" | "title" | "trainingId">): string {
  return [personId, trainingId ?? normalizeString(title), Number(doneOn)].join(" ");
}

/**
 * Somebody on two sheets of a list, or on one that comes twice, took a training once that day. A correction takes the
 * place of a record that's there, so it always comes in.
 */
async function dropKnown(
  db: SystemDb,
  proofs: readonly OutsideProof[],
): Promise<readonly OutsideProof[]> {
  const known = await db.query.teamsProofs.findMany({
    columns: { doneOn: true, personId: true, title: true, trainingId: true },
    where: {
      correctedBy: false,
      personId: { in: [...new Set(proofs.map(({ personId }) => personId))] },
      source: "beforeZoonk",
    },
  });

  const has = new Set(known.map((proof) => toKey(proof)));
  const listed = proofs.filter(({ correctsId }) => !correctsId);

  const added = [...new Map(listed.map((proof) => [toKey(proof), proof])).entries()].flatMap(
    ([key, proof]) => (has.has(key) ? [] : [proof]),
  );

  return [...proofs.filter(({ correctsId }) => correctsId), ...added];
}

/**
 * Marked as from somewhere else for good. A law's own dates say until when it's good when nobody did, and
 * whoever has it isn't asked again before a month from that day.
 */
export async function addOutsideProofs(
  tx: TransactionClient,
  { confirmedBy, importId, now, organizationId, proofs: said, source }: Asked,
): Promise<number> {
  const db = systemDb(tx, organizationId);

  // Before anything is read, or two lists added at once both miss what the other one adds.
  const saidOf = said.map(({ personId }) => personId);
  await lockPeople(tx, { organizationId, personIds: await findEveryRow(db, saidOf) });

  const proofs = source === "beforeZoonk" ? await dropKnown(db, said) : said;

  const personIds = proofs.map(({ personId }) => personId);
  const trainingIds = proofs.flatMap(({ trainingId }) => trainingId ?? []);

  const [company, people, trainings, works] = await Promise.all([
    db.query.teamsCompanies.findFirst().then(foundRow),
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

  // What they took before, in an earlier stay too, and what comes with it on the same list.
  const nowOf = await db.findEarlier(people);

  const before = await db.query.teamsProofs.findMany({
    columns: { doneOn: true, lawGroup: true, personId: true, trainingId: true },
    where: {
      correctedBy: false,
      personId: { in: [...personIds, ...nowOf.keys()] },
      trainingId: { in: [...trainingIds] },
    },
  });

  const recordsOf = Map.groupBy(
    [...before, ...proofs.map((proof) => ({ ...proof, lawGroup: null }))],
    ({ personId }) => nowOf.get(personId) ?? personId,
  );

  const today = getCompanyDay(company, now);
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
      trainings.map(async (training) => {
        const law = findLaw(company, training);

        return [
          training.id,
          law && { ...law, hash: await keepText(db, writeLaw({ ...law, taught: [] })) },
        ] as const;
      }),
    ),
  );

  type Law = NonNullable<ReturnType<(typeof laws)["get"]>>;

  /** By the group somebody said they're in. With none said they're most people, whose interval is the first one's. */
  const findEnd = (
    law: Law,
    {
      doneOn,
      person,
      trainingId,
    }: { doneOn: Date; person: (typeof people)[number]; trainingId: string },
  ): Date | null => {
    const theirs = works
      .filter((work) => work.personId === person.id && work.trainingId === trainingId)
      .flatMap(({ assignment, lawGroup }) => lawGroup ?? assignment.lawGroup ?? []);

    const leads = person.groups.some((group) => group.leads);

    const clocks = (theirs.length > 0 ? theirs : [null]).map((lawGroup) =>
      getClock(law.card, toPersonReader(law, { lawGroup, leads, said: person.lawGroups })),
    );

    const isFirst = isFirstClass(
      { doneOn, lawGroup: null, trainingId },
      recordsOf.get(person.id) ?? [],
    );

    const ends = clocks.flatMap((clock) => findLawEnd(clock, { doneOn, isFirst }) ?? []);

    return ends.length > 0 ? earliest(...ends) : null;
  };

  const rows = proofs.flatMap(({ personId, trainingId, ...proof }) => {
    const person = personOf.get(personId);
    const law = trainingId ? laws.get(trainingId) : undefined;
    const card = law?.card ?? null;
    const { doneOn } = proof;

    const validUntil =
      proof.validUntil ??
      (law && person && trainingId ? findEnd(law, { doneOn, person, trainingId }) : null);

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
            keepUntil: getKeptFor({ card, doneOn, place: toPlace(company), validUntil }).until,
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

  // What nobody opened yet leaves the list of whoever has it for longer than a month.
  const soon = addDays(today, ROUND_AHEAD_DAYS);

  await Promise.all(
    trainings.map(async ({ id }) => {
      const covered = rows
        .filter(
          ({ trainingId, validUntil }) => trainingId === id && (!validUntil || validUntil > soon),
        )
        .map(({ personId }) => personId);

      await dropUnbegun(db, { personIds: await findEveryRow(db, covered), trainingId: id });
    }),
  );

  const given = rows.map(({ personId }) => personId);
  await giveMissing(tx, { now, organizationId, personIds: await findEveryRow(db, given) });
  return rows.length;
}
