import "server-only";
import { type TeamsOwnPart, type TeamsProof, type TransactionClient } from "@zoonk/db";
import { createCertificateCode } from "../../../certificates/_utils/certificate-code";
import { type Requirement } from "../../../requirements/requirement-contract";
import { type SystemDb, systemDb } from "../../access/system-db";
import { hashText } from "../texts";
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
      person: true,
      training: { include: { editions: true, policy: true, situation: true } },
    },
    where: { id: workId },
  });
}

/** Until when it's good: the soonest of what the company asked and what everybody's law does. */
function validUntil({
  card,
  work: { assignment, doneOn },
}: {
  card: Requirement | null;
  work: Finished;
}) {
  const byLaw = (card?.when.again ?? []).flatMap((clause) =>
    clause.for || clause.months === "companySets" ? [] : [clause.months],
  );

  const months = [...byLaw, ...(assignment.everyMonths ? [assignment.everyMonths] : [])];
  return doneOn && months.length > 0 ? addMonths(doneOn, Math.min(...months)) : null;
}

/** The longest a law wants any part of it kept. Null: it goes with the person. */
function keepUntil({
  card,
  doneOn,
  until,
}: {
  card: Requirement | null;
  doneOn: Date;
  until: Date | null;
}): Date | null {
  const days = (card?.proof.keep ?? []).map(({ after, years }) =>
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

/** The only place a proof of something done here is made, from a work that was just finished. */
export async function writeProof(
  tx: TransactionClient,
  {
    card,
    organizationId,
    parts,
    withoutPractice,
    work,
  }: {
    card: Requirement | null;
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
  const until = validUntil({ card, work });
  const least = leastSeconds(card);
  const signature = signatureSchema.safeParse(work.signature).data;
  const law = card && JSON.stringify(card);
  const cardHash = law && hashText(law);

  if (law && cardHash) {
    await db.teamsText.createMany({
      data: [{ hash: cardHash, kind: "card", language: "en", title: card.name.en, words: law }],
      skipDuplicates: true,
    });
  }

  return db.teamsProof.create({
    data: {
      cardHash,
      cardId: card?.id,
      code: createCertificateCode(),
      doneOn,
      fileUrl: signature?.sheet?.fileUrl,
      keepUntil: keepUntil({ card, doneOn, until }),
      language: work.language,
      lawFields: (card && training.companyFacts) ?? undefined,
      minimumMet: least === null ? null : countSeconds(parts) >= least,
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
