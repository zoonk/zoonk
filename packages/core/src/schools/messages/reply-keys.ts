import "server-only";
import { prisma } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { z } from "zod";
import { digestSecret } from "../access/seal";

const ANSWERS_FOR_DAYS = 30;

const offerSchema = z.object({ deliveryId: z.string(), way: z.int().min(0) });

/** A sent message by its provider's name for it, or a phone by its number. Never either one as it is. */
type Sent = { providerId: string } | { phone: string };

function digestSent(sent: Sent): string {
  return "phone" in sent
    ? digestSecret(`reply-phone:${sent.phone}`)
    : digestSecret(`reply-message:${sent.providerId}`);
}

/**
 * An answer by text or WhatsApp arrives with a phone and no school. This says whose message it answers: the
 * very one it quotes, or the last that went to that phone.
 */
export async function rememberSent({
  deliveryId,
  now,
  personId,
  phone,
  providerId,
  schoolId,
  way,
}: {
  deliveryId: string;
  now: Date;
  personId: string;
  phone: string;
  providerId: string | null;
  schoolId: string;
  /** Which of the copy's tries it was. */
  way: number;
}): Promise<void> {
  const endsAt = new Date(now.getTime() + ANSWERS_FOR_DAYS * MS_PER_DAY);
  const data = { endsAt, kind: "reply" as const, offers: { deliveryId, way }, personId, schoolId };
  const sent: Sent[] = [{ phone }, ...(providerId ? [{ providerId }] : [])];

  await Promise.all(
    sent.map((one) => {
      const digest = digestSent(one);

      return prisma.schoolKey.upsert({
        create: { ...data, digest },
        select: { id: true },
        update: data,
        where: { digest },
      });
    }),
  );
}

/** Which delivery an answer is for: what it quotes first, then the last one its phone got. */
export async function findAnswered({
  phone,
  quotes,
}: {
  phone: string;
  quotes: string | null;
}): Promise<{ deliveryId: string; schoolId: string; way: number } | null> {
  const digests = [...(quotes ? [digestSent({ providerId: quotes })] : []), digestSent({ phone })];

  const keys = await prisma.schoolKey.findMany({
    where: { digest: { in: digests }, endsAt: { gt: new Date() }, kind: "reply" },
  });

  const key = digests.flatMap((digest) => keys.find((one) => one.digest === digest) ?? [])[0];
  return key ? { ...offerSchema.parse(key.offers), schoolId: key.schoolId } : null;
}

/** Keys past their end find nothing already. This takes them out. */
export async function forgetSent(now: Date): Promise<number> {
  const { count } = await prisma.schoolKey.deleteMany({
    where: { endsAt: { lt: now }, kind: "reply" },
  });

  return count;
}
