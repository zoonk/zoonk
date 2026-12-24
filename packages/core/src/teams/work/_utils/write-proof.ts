import "server-only";
import { type TeamsOwnPart, type TeamsProof, type TransactionClient } from "@zoonk/db";
import { createCertificateCode } from "../../../certificates/_utils/certificate-code";
import { type RequirementFacts, mayHoldFor, pickClause } from "../../../requirements/applies-to";
import { type LawCard } from "../../../requirements/requirement-contract";
import { type SystemDb, systemDb } from "../../access/system-db";
import { keepText } from "../texts";
import { signatureSchema } from "../work-facts";
import { addMonths } from "./days";
import { countSeconds, leastSeconds } from "./list-needs";

const MONTHS_PER_YEAR = 12;

type Finished = NonNullable<Awaited<ReturnType<typeof readFinished>>>;

/** Everything a proof says, as it is this day. */
export function readFinished(db: SystemDb, workId: string) {
  return db.teamsWork.findFirst({
    include: {
      assignment: true,
      person: { include: { groups: { select: { leads: true } } } },
      training: { include: { editions: true, policy: true, situation: true } },
    },
    where: { id: workId },
  });
}

/** The law it answers, and the company and the person as that law asks about them. */
type Law = { card: LawCard | null; facts: RequirementFacts };

/** Until when it's good: the soonest of what the company asked and what the law does. */
function validUntil({
  assignment,
  card,
  doneOn,
  facts,
}: Law & Pick<Finished, "assignment" | "doneOn">): Date | null {
  const byLaw = pickClause(card?.when.again ?? [], facts)?.months ?? "companySets";

  const months = [
    ...(byLaw === "companySets" ? [] : [byLaw]),
    ...(assignment.everyMonths ? [assignment.everyMonths] : []),
  ];

  return doneOn && months.length > 0 ? addMonths(doneOn, Math.min(...months)) : null;
}

/**
 * The longest a law may want any part of it kept, counting whatever the company didn't rule out. Null: no law we know
 * asks, and it goes with the person.
 */
export function getKeepUntil({
  card,
  doneOn,
  facts,
  until,
}: Law & { doneOn: Date; until: Date | null }): Date | null {
  const days = (card?.proof.keep ?? [])
    .filter((clause) => mayHoldFor(clause.for, facts))
    .map(({ after, years }) =>
      addMonths(after === "expiry" ? (until ?? doneOn) : doneOn, years * MONTHS_PER_YEAR),
    );

  return days.length > 0 ? new Date(Math.max(...days.map(Number))) : null;
}

/** The latest way they signed in, which is all a session keeps. */
async function readSignedInWith(tx: TransactionClient, userId: string | null) {
  const session =
    userId &&
    (await tx.session.findFirst({
      orderBy: { updatedAt: "desc" },
      select: { signedInWith: true },
      where: { signedInWith: { not: null }, userId },
    }));

  return session ? session.signedInWith : null;
}

/** Keeps what a law's card said that day, since a card has no version, and returns its hash. */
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
    parts: readonly Pick<TeamsOwnPart, "seconds" | "textHash">[];
    withoutPractice: boolean;
    work: Finished;
  },
): Promise<TeamsProof | null> {
  const { doneOn, person, training } = work;

  if (!doneOn || !training) {
    return null;
  }

  const db = systemDb(tx, organizationId);
  const until = validUntil({ assignment: work.assignment, card, doneOn, facts });
  const least = leastSeconds({ card, facts, isFirstTime });
  const signature = signatureSchema.safeParse(work.signature).data;
  const cardHash = card && (await keepCard(db, card));

  return db.teamsProof.create({
    data: {
      cardHash,
      cardId: card?.id,
      code: createCertificateCode(),
      doneOn,
      fileUrl: signature?.sheet?.fileUrl,
      keepUntil: getKeepUntil({ card, doneOn, facts, until }),
      language: work.language,
      lawFields: (card && training.companyFacts) ?? undefined,
      // Nobody measured a training given in a room or somewhere else.
      minimumMet: least === null || parts.length === 0 ? null : countSeconds(parts) >= least,
      personId: person.id,
      personName: person.name,
      personNumber: person.number,
      plannedMinutes: work.plannedMinutes,
      result: work.result,
      signature: signature ?? undefined,
      signedInWith: await readSignedInWith(tx, person.userId),
      source: parts.length === 0 && work.taughtOn ? "inPerson" : "here",
      startedOn: work.startedOn,
      taughtAt: work.taughtAt,
      taughtBy: work.taughtBy,
      taughtOn: work.taughtOn,
      textHashes: [
        ...new Set([
          ...parts.flatMap(({ textHash }) => textHash ?? []),
          ...(signature?.policy ? [signature.policy.textHash] : []),
        ]),
      ],
      title: training.title,
      trainingId: training.id,
      trainingVersion: work.trainingVersion,
      validUntil: until,
      withoutPractice,
      workId: work.id,
    },
  });
}
