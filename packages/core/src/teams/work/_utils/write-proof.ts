import "server-only";
import { type TeamsOwnPart, type TeamsProof, type TransactionClient, tables } from "@zoonk/db";
import { earliest } from "@zoonk/utils/calendar-day";
import { inTurn } from "../../../_utils/in-turn";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { findRoundEnd, getClock } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type LawReader } from "../../../requirements/where";
import { type SystemDb, systemDb } from "../../access/system-db";
import { keepText } from "../texts";
import { signatureSchema } from "../work-facts";
import { findSignIn } from "./find-sign-in";
import { getKeptFor } from "./kept-for";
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

/** What a law's card said that day, since a card has no version. Returns its hash. */
export function keepCard(db: SystemDb, card: LawCard): Promise<string> {
  return keepText(db, {
    kind: "card",
    language: "en",
    title: card.name.en,
    words: JSON.stringify(card),
  });
}

export type ToProve = Law & {
  isFirstTime: boolean;
  parts: readonly Pick<TeamsOwnPart, "doneAt" | "seconds" | "signedInWith" | "textHash">[];
  withoutPractice: boolean;
  work: Finished;
};

/** One card said the same to everybody who finished together. */
async function keepCards(
  db: SystemDb,
  proving: readonly ToProve[],
): Promise<ReadonlyMap<string, string>> {
  const cards = new Map(proving.flatMap(({ card }) => (card ? [[card.id, card] as const] : [])));
  const hashes = new Map<string, string>();

  await inTurn(cards.values(), async (card) => {
    hashes.set(card.id, await keepCard(db, card));
  });

  return hashes;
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
      cardHash: (card && hashes.get(card.id)) ?? null,
      cardId: card?.id,
      code: createRandomCode(CERTIFICATE_CODE_LENGTH),
      doneOn,
      fileUrl: signature?.sheet?.fileUrl,
      keepUntil: getKeptFor({ card, doneOn, place: reader.place, validUntil }).until,
      language: work.language,
      lawFields: (card && training.companyFacts) ?? undefined,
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
      textHashes: [
        ...new Set([
          ...parts.flatMap(({ textHash }) => textHash ?? []),
          ...[signature?.words, signature?.policy].flatMap((read) => read?.textHash ?? []),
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
  const hashes = await keepCards(db, proving);
  const proofs = await Promise.all(proving.map((one) => toProof(db, { ...one, hashes })));
  const rows = proofs.flat();

  return rows.length === 0 ? [] : db.insert(tables.teamsProofs).values(rows).returning();
}
