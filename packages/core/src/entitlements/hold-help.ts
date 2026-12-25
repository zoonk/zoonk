import "server-only";
import { type TransactionClient } from "@zoonk/db";
import { readAiPrice } from "../brands/billing/_utils/ai-price";
import { placeHolds } from "../brands/billing/holds";
import { type ClaimSubject, findWorkSponsor } from "./_utils/find-sponsor";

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
}: {
  costMicros: number;
  requestId: string;
  subject: ClaimSubject;
  tx: TransactionClient;
  userId: string;
}): Promise<string | null> {
  const price = readAiPrice();

  if (price === null) {
    return null;
  }

  const now = new Date();

  const user = await tx.query.users.findFirst({
    columns: { isAnonymous: true },
    where: { id: userId },
  });

  const sponsor = user?.isAnonymous
    ? null
    : await findWorkSponsor({ db: tx, now, subject, userId });

  const held =
    sponsor &&
    (await placeHolds(tx, {
      asks: [{ id: `help:${requestId}`, micros: Math.ceil(costMicros * price), work: "call" }],
      goalId: sponsor.goalId,
      lessonId: subject.lessonId,
      now,
      organizationId: sponsor.organizationId,
      started: true,
      userId,
    }));

  return held?.status === "held" ? (held.ids[0] ?? null) : null;
}
