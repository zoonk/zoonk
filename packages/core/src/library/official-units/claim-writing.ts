import "server-only";
import {
  type ContentPayer,
  type ContentPiece,
  type ContentStage,
  type TransactionClient,
  prisma,
} from "@zoonk/db";
import { sumOf } from "@zoonk/utils/number";

/** Set aside for a piece until we know what it cost: what whole runs came to on average, in dollars. */
export const FORECAST_USD: Record<ContentPiece, number> = { classPlan: 1, lessons: 1.65 };

/** Who pays for what a school asks for, and the most it may come to. */
export type ContentPayment = {
  limitUsd: number;
  organizationId: string;
  /** Of a shared pot, the most that goes to one person, whichever of these schools they ask from. */
  share?: { limitUsd: number; organizationIds: readonly string[] };
  payer: Exclude<ContentPayer, "zoonk">;
  subscriptionId: string | null;
};

/** The first day of the month a pot belongs to, everywhere at once. */
function getPotMonth(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
}

/** What tells one piece of writing from another: whoever asks for the same shares it. */
export type WritingKey = { itemId: string; language: string; stage: ContentStage | null };

/** One item to write, with the pieces nobody has. */
export type WantedItem = WritingKey & {
  gradeKey: string;
  minutes: number;
  pieces: ContentPiece[];
  subjectKey: string;
};

type Claim =
  | { runs: WritingKey[]; status: "claimed" }
  /** Somebody else has all of it. */
  | { status: "taken" }
  /** What's left doesn't cover it. Nothing was claimed. */
  | { status: "full" };

type Payment = ContentPayment | { limitUsd: number; payer: "zoonk" };

function getPayerWhere({ payment, now }: { now: Date; payment: Payment }) {
  return payment.payer === "alone" || payment.payer === "zoonk"
    ? { createdAt: { gte: getPotMonth(now) }, payer: payment.payer }
    : { subscriptionId: payment.subscriptionId };
}

type SpentRow = { costUsd: number | null; forecastUsd: number; organizationId: string | null };

/** What was spent, with what's set aside for whatever is still being written. */
export function sumSpent(rows: readonly SpentRow[]): number {
  return sumOf(rows.map(({ costUsd, forecastUsd }) => costUsd ?? forecastUsd));
}

async function isFull({
  db,
  forecast,
  now,
  payment,
}: {
  db: Pick<TransactionClient, "contentWriting">;
  forecast: number;
  now: Date;
  payment: Payment;
}): Promise<boolean> {
  const rows = await db.contentWriting.findMany({
    select: { costUsd: true, forecastUsd: true, organizationId: true },
    where: getPayerWhere({ now, payment }),
  });

  if (sumSpent(rows) + forecast > payment.limitUsd) {
    return true;
  }

  if (payment.payer === "zoonk" || !payment.share) {
    return false;
  }

  const { limitUsd, organizationIds } = payment.share;
  const own = rows.filter(({ organizationId: id }) => id !== null && organizationIds.includes(id));
  return sumSpent(own) + forecast > limitUsd;
}

/** What our own team had written this month. */
export async function readZoonkSpent(now: Date): Promise<number> {
  return sumSpent(
    await prisma.contentWriting.findMany({
      where: getPayerWhere({ now, payment: { limitUsd: 0, payer: "zoonk" } }),
    }),
  );
}

export function forecastItems(items: readonly Pick<WantedItem, "pieces">[]): number {
  return sumOf(items.flatMap(({ pieces }) => pieces.map((piece) => FORECAST_USD[piece])));
}

/** Whether these pieces are more than the payer has left. A claim asks again, under the payer's lock. */
export function isPastLimit({
  now,
  payment,
  pieces,
}: {
  now: Date;
  payment: ContentPayment;
  pieces: readonly ContentPiece[];
}): Promise<boolean> {
  return isFull({
    db: prisma,
    forecast: sumOf(pieces.map((piece) => FORECAST_USD[piece])),
    now,
    payment,
  });
}

/**
 * Takes a whole unit for one payer, or none of it: what nobody has of it is set aside under the payer's lock
 * before anything is spent. What somebody else is writing is left to them.
 */
export async function claimWriting({
  canWait,
  items,
  now,
  payment,
}: {
  canWait: boolean;
  items: readonly WantedItem[];
  now: Date;
  payment: Payment;
}): Promise<Claim> {
  const lock =
    payment.payer === "alone" || payment.payer === "zoonk" ? payment.payer : payment.subscriptionId;

  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`content:${lock}`}, 0))::text`;

    const taken = await tx.contentWriting.findMany({
      select: { itemId: true, language: true, piece: true, stage: true },
      where: { itemId: { in: items.map(({ itemId }) => itemId) } },
    });

    const free = items.flatMap(({ pieces, ...item }) =>
      pieces
        .filter(
          (piece) =>
            !taken.some(
              (one) =>
                one.itemId === item.itemId &&
                one.language === item.language &&
                one.piece === piece &&
                one.stage === item.stage,
            ),
        )
        .map((piece) => ({ ...item, piece })),
    );

    if (free.length === 0) {
      return { status: "taken" };
    }

    const forecast = sumOf(free.map(({ piece }) => FORECAST_USD[piece]));

    if (await isFull({ db: tx, forecast, now, payment })) {
      return { status: "full" };
    }

    // Another payer holds another lock, so two may still reach the same row. One of them gets it.
    const claimed = await tx.contentWriting.createManyAndReturn({
      data: free.map((row) => ({
        ...row,
        canWait,
        forecastUsd: FORECAST_USD[row.piece],
        organizationId: payment.payer === "zoonk" ? null : payment.organizationId,
        payer: payment.payer,
        subscriptionId: payment.payer === "zoonk" ? null : payment.subscriptionId,
      })),
      select: { itemId: true, language: true, stage: true },
      skipDuplicates: true,
    });

    const runs = new Map(claimed.map((key) => [key.itemId, key]));
    return runs.size === 0 ? { status: "taken" } : { runs: [...runs.values()], status: "claimed" };
  });
}
