import "server-only";
import { type TeamsOwnPart, type TeamsProof, type TransactionClient, tables } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { findRoundEnd, getClock } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { listTaught } from "../../../requirements/taught";
import { type LawReader } from "../../../requirements/where";
import { type SystemDb, systemDb } from "../../access/system-db";
import { toLawPointKey } from "../../required/_utils/law-lessons";
import { readCompanyPart } from "../../required/company-part";
import { keepTexts } from "../texts";
import { signatureSchema } from "../work-facts";
import { findSignIn } from "./find-sign-in";
import { getKeptFor } from "./kept-for";
import { writeLaw } from "./kept-law";
import { countSeconds, leastSeconds } from "./list-needs";
import { WITH_ITS_RULES } from "./open-works";

type Finished = NonNullable<Awaited<ReturnType<typeof readFinished>>>;

export function readFinished(db: SystemDb, workId: string) {
  return db.query.teamsWorks
    .findFirst({ ...WITH_ITS_RULES, where: { id: workId } })
    .then((row) => row ?? null);
}

type Law = { card: LawCard | null; reader: LawReader };

/** Counted from the day they did it. While nobody said which of a law's schedules is the company's, there's none. */
function findEnd({
  assignment,
  card,
  doneOn,
  isFirstTime,
  reader,
}: Law & Pick<Finished, "assignment"> & { doneOn: Date; isFirstTime: boolean }): Date | null {
  const clock = card && getClock(card, reader);
  const season = clock?.season ?? null;
  const byLaw = (isFirstTime ? clock?.monthsAtFirst : null) ?? clock?.everyMonths ?? null;

  const ends = [byLaw, assignment.everyMonths]
    .filter((months) => months !== null)
    .map((months) =>
      findRoundEnd(doneOn, { months, season: months === clock?.everyMonths ? season : null }),
    );

  return ends.length > 0 ? earliest(...ends) : null;
}

/** What people read of it in another language is in the texts they signed. */
function readLawFields(training: NonNullable<Finished["training"]>) {
  const { inOthers: _, ...said } = readCompanyPart(training);
  return said;
}

export type ToProve = Law & {
  isFirstTime: boolean;
  parts: readonly Pick<TeamsOwnPart, "doneAt" | "seconds" | "signedInWith" | "textHash">[];
  withoutPractice: boolean;
  work: Finished;
};

/** The law as the company read it that day, with what each person was taught of it. */
async function keepWhatWasTaught(
  db: SystemDb,
  proving: readonly ToProve[],
): Promise<ReadonlyMap<string, string>> {
  // What a company's own copy of a law's course no longer teaches, or left out on purpose.
  const untaught = await db.query.teamsPoints.findMany({
    columns: { key: true, trainingId: true },
    where: {
      state: { in: ["leftOut", "open"] },
      trainingId: { in: [...new Set(proving.flatMap(({ work }) => work.trainingId ?? []))] },
    },
  });

  const laws = proving.flatMap(({ card, parts, reader, work }) => {
    if (!card) {
      return [];
    }

    const how = { class: work.taughtOn !== null, lessons: parts.length > 0 };

    const taught = listTaught(card, { how, reader }).filter(({ id }) =>
      untaught.every(
        ({ key, trainingId }) => trainingId !== work.trainingId || key !== toLawPointKey(id),
      ),
    );

    return [
      {
        law: writeLaw({ card, reader, taught: taught.map(({ words }) => words) }),
        workId: work.id,
      },
    ];
  });

  const hashes = await keepTexts(
    db,
    laws.map(({ law }) => law),
  );

  return new Map(laws.map(({ workId }, index) => [workId, hashes[index] ?? ""]));
}

async function toProof(
  db: SystemDb,
  {
    card,
    hashes,
    isFirstTime,
    parts,
    reader,
    withoutPractice,
    work,
  }: ToProve & { hashes: ReadonlyMap<string, string> },
) {
  const { assignment, doneOn, person, training } = work;

  if (!doneOn || !training) {
    return [];
  }

  const validUntil = findEnd({ assignment, card, doneOn, isFirstTime, reader });
  const least = leastSeconds({ card, isFirstTime, reader });
  const signature = signatureSchema.safeParse(work.signature).data;
  const isInPerson = parts.length === 0 && work.taughtOn !== null;

  return [
    {
      cardHash: hashes.get(work.id) ?? null,
      cardId: card?.id,
      code: createRandomCode(CERTIFICATE_CODE_LENGTH),
      doneOn,
      fileUrl: signature?.sheet?.fileUrl,
      jobTitle: work.jobTitle,
      keepUntil: getKeptFor({ card, doneOn, place: reader.place, validUntil }).until,
      language: work.language,
      lawFields: card && training.companyFacts ? readLawFields(training) : undefined,
      lawGroup: work.lawGroup,
      minimumMet: least === null || parts.length === 0 ? null : countSeconds(parts) >= least,
      personId: person.id,
      personName: person.name,
      personNumber: person.number,
      plannedMinutes: work.plannedMinutes,
      result: work.result,
      signature: signature ?? undefined,
      signedInWith: isInPerson ? null : await findSignIn(db, { parts, work }),
      source: isInPerson ? ("inPerson" as const) : ("here" as const),
      startedOn: work.startedOn,
      taughtAt: work.taughtAt,
      taughtBy: work.taughtBy,
      taughtOn: work.taughtOn,
      taughtQualification: work.taughtQualification,
      textHashes: [
        ...new Set([
          ...parts.flatMap(({ textHash }) => textHash ?? []),
          ...[signature?.words, signature?.policy].flatMap((read) =>
            [read?.textHash, read?.of].flatMap((hash) => hash ?? []),
          ),
        ]),
      ],
      title: training.title,
      trainingId: training.id,
      trainingVersion: work.trainingVersion,
      validUntil,
      withoutPractice,
      workId: work.id,
    },
  ];
}

/** The only place a proof of something done here is made, from works that were just finished. */
export async function writeProofs(
  tx: TransactionClient,
  { organizationId, proving }: { organizationId: string; proving: readonly ToProve[] },
): Promise<TeamsProof[]> {
  const db = systemDb(tx, organizationId);
  const hashes = await keepWhatWasTaught(db, proving);
  const proofs = await Promise.all(proving.map((one) => toProof(db, { ...one, hashes })));
  const rows = proofs.flat();

  return rows.length === 0 ? [] : db.insert(tables.teamsProofs).values(rows).returning();
}
