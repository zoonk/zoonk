import "server-only";
import { randomUUID } from "node:crypto";
import { type TransactionClient } from "@zoonk/db";
import { readAiPrice } from "../brands/billing/_utils/ai-price";
import { placeHolds } from "../brands/billing/holds";
import { findPlus } from "../plus/find-plus";
import { holdOwnLearning } from "../teams/cover/hold-own-learning";
import { isPaidStart } from "./_utils/admit-cover";
import { type ClaimSubject, findWorkSponsor } from "./_utils/find-sponsor";

type Help = {
  costMicros: number;
  requestId: string;
  subject: ClaimSubject;
  tx: TransactionClient;
  userId: string;
};

/** The company they work for, when it's the one that pays for what they picked alone. */
async function holdCoveredHelp({
  micros,
  now,
  requestId,
  subject,
  tx,
  userId,
}: Omit<Help, "costMicros"> & { micros: number; now: Date }): Promise<string | null> {
  const plus = await findPlus({ db: tx, now, subject, userId });

  if (plus?.kind !== "company") {
    return null;
  }

  const { organizationId } = plus;

  const held = await holdOwnLearning(tx, {
    asks: [{ id: `help:${requestId}:${randomUUID()}`, micros, work: "call" }],
    goalId: subject.goalId,
    kind: "assist",
    lessonId: subject.lessonId,
    now,
    organizationId,
    started: await isPaidStart(tx, { lessonId: subject.lessonId, organizationId, userId }),
    userId,
  });

  return held.status === "held" ? held.holdId : null;
}

/**
 * For help that comes with what the learner already opened and takes nothing from any allowance: the
 * company that pays for the lesson or goal pays for the call. Null leaves it to Zoonk.
 */
export async function holdHelp({
  costMicros,
  requestId,
  subject,
  tx,
  userId,
}: Help): Promise<string | null> {
  const price = readAiPrice();

  if (price === null) {
    return null;
  }

  const now = new Date();

  const user = await tx.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  if (user?.isAnonymous) {
    return null;
  }

  const micros = Math.ceil(costMicros * price);
  const sponsor = await findWorkSponsor({ db: tx, now, subject, userId });

  if (!sponsor) {
    return holdCoveredHelp({ micros, now, requestId, subject, tx, userId });
  }

  const held = await placeHolds(tx, {
    asks: [{ id: `help:${requestId}`, micros, work: "call" }],
    goalId: sponsor.goalId,
    lessonId: subject.lessonId,
    now,
    organizationId: sponsor.organizationId,
    started: true,
    userId,
  });

  return held.status === "held" ? (held.ids[0] ?? null) : null;
}
