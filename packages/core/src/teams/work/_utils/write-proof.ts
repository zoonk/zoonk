import "server-only";
import {
  type TeamsOwnPart,
  type TeamsProof,
  type TransactionClient,
  foundRow,
  tables,
} from "@zoonk/db";
import { MONTHS_PER_YEAR, addDays, addMonths } from "@zoonk/utils/calendar-day";
import { createRandomCode } from "../../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../../certificates/certificate-contract";
import { type RequirementFacts } from "../../../requirements/applies-to";
import { listSaid } from "../../../requirements/claims";
import { getClock } from "../../../requirements/clocks";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type SystemDb, systemDb } from "../../access/system-db";
import { keepText } from "../texts";
import { signatureSchema } from "../work-facts";
import { findSignIn } from "./find-sign-in";
import { countSeconds, leastSeconds } from "./list-needs";
import { WITH_ITS_RULES } from "./open-works";

type Finished = NonNullable<Awaited<ReturnType<typeof readFinished>>>;

export function readFinished(db: SystemDb, workId: string) {
  return db.query.teamsWorks
    .findFirst({ ...WITH_ITS_RULES, where: { id: workId } })
    .then((row) => row ?? null);
}

type Law = { card: LawCard | null; facts: RequirementFacts };

function validUntil({
  assignment,
  card,
  doneOn,
  facts,
  isFirstTime,
}: Law & Pick<Finished, "assignment" | "doneOn"> & { isFirstTime: boolean }): Date | null {
  const clock = card && getClock(card, facts);
  const byLaw = (isFirstTime ? clock?.monthsAtFirst : null) ?? clock?.everyMonths ?? null;

  const months = [byLaw, assignment.everyMonths].filter((some) => some !== null);

  return doneOn && months.length > 0 ? addMonths(doneOn, Math.min(...months)) : null;
}

type Kept = { doneOn: Date; until: Date | null };

/** Nobody knows the day somebody will leave, and until then every round is kept, so it's never known ahead. */
export function isKeptAfterLeaving({ card, facts }: Law): boolean {
  return (
    card !== null &&
    listSaid(card.proof.keepFor, facts).some(
      ({ after }) => after === "leaving" || after === "event",
    )
  );
}

/**
 * The longest a law may want any part of it kept, counting whatever the company didn't rule out. `leftOn` is the
 * person's last day, for a law that counts from it. Null: no law we know asks, and it goes with the person.
 */
export function getKeepUntil({
  card,
  doneOn,
  facts,
  leftOn = null,
  until,
}: Kept & Law & { leftOn?: Date | null }): Date | null {
  const last = leftOn ?? doneOn;
  const starts = { event: last, expiry: until ?? doneOn, leaving: last, training: doneOn };

  const days = listSaid(card?.proof.keepFor ?? [], facts).map(({ after, days: more = 0, years }) =>
    addDays(addMonths(starts[after], years * MONTHS_PER_YEAR), more),
  );

  return days.length > 0 ? new Date(Math.max(...days.map(Number))) : null;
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

/** The only place a proof of something done here is made, from a work that was just finished. */
export async function writeProof(
  tx: TransactionClient,
  {
    card,
    facts,
    isFirstTime,
    organizationId,
    parts,
    withoutPractice,
    work,
  }: Law & {
    isFirstTime: boolean;
    organizationId: string;
    parts: readonly Pick<TeamsOwnPart, "doneAt" | "seconds" | "signedInWith" | "textHash">[];
    withoutPractice: boolean;
    work: Finished;
  },
): Promise<TeamsProof | null> {
  const { doneOn, person, training } = work;

  if (!doneOn || !training) {
    return null;
  }

  const db = systemDb(tx, organizationId);
  const until = validUntil({ assignment: work.assignment, card, doneOn, facts, isFirstTime });
  const least = leastSeconds({ card, facts, isFirstTime });
  const signature = signatureSchema.safeParse(work.signature).data;
  const cardHash = card && (await keepCard(db, card));
  const isInPerson = parts.length === 0 && work.taughtOn !== null;

  return db
    .insert(tables.teamsProofs)
    .values({
      cardHash,
      cardId: card?.id,
      code: createRandomCode(CERTIFICATE_CODE_LENGTH),
      doneOn,
      fileUrl: signature?.sheet?.fileUrl,
      keepUntil: getKeepUntil({ card, doneOn, facts, until }),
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
      source: isInPerson ? "inPerson" : "here",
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
      validUntil: until,
      withoutPractice,
      workId: work.id,
    })
    .returning()
    .then(foundRow);
}
