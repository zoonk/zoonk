import "server-only";
import {
  type ContentPayer,
  type ContentPiece,
  type ContentStage,
  type ContentWriting,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sql,
  sum,
  tables,
} from "@zoonk/db";
import { sumOf } from "@zoonk/utils/number";

/** What's written of an official item, which is everyone's. */
export type ItemPiece = Exclude<
  ContentPiece,
  "languageLesson" | "levelTest" | "ownLesson" | "questions" | "topicLesson"
>;

/**
 * Set aside for a piece until we know what it cost: what whole runs came to on average, in dollars. Nobody has
 * run `writingTask` or `questions` yet, so each is worked out from what the same models took for as many words.
 */
const FORECAST_USD: Record<ContentPiece, number> = {
  classPlan: 1,
  languageLesson: 0.2,
  lessons: 1.65,
  levelTest: 1.1,
  ownLesson: 1,
  questions: 0.15,
  topicLesson: 1,
  writingTask: 0.35,
};

/** The most that may be spent on some of what's written, and which. Dollars. */
export type ContentLimit = {
  limitUsd: number;
  /** Null counts everything since the first. */
  since: Date | null;
  where: { payer?: ContentPayer; piece?: ContentPiece; subscriptionId?: string };
};

/** Who pays, and every limit a new piece has to fit in. */
export type ContentPayment = {
  limits: readonly ContentLimit[];
  /** The school that asks. Null for our team. */
  organizationId: string | null;
  payer: ContentPayer;
  subscriptionId: string | null;
};

/** One amount a month for all of a payer's together. */
export function getPot({
  limitUsd,
  now,
  payer,
}: {
  limitUsd: number;
  now: Date;
  payer: ContentPayer;
}): ContentLimit {
  return {
    limitUsd,
    since: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)),
    where: { payer },
  };
}

/** What tells one piece of writing from another: whoever asks for the same shares it. */
export type WritingKey = { itemId: string; language: string; stage: ContentStage | null };

/** One item to write, with the pieces nobody has. */
export type WantedItem = WritingKey & {
  gradeKey: string;
  /** Somebody asked again for what had stopped. */
  isAgain?: boolean;
  minutes: number;
  pieces: ContentPiece[];
  /** How many, for `questions`, which are written again each time somebody asks. */
  questions?: number;
  subjectKey: string;
};

type Claim =
  | { runs: WritingKey[]; status: "claimed" }
  /** Somebody else has all of it. */
  | { status: "taken" }
  /** What's left doesn't cover it. Nothing was claimed. */
  | { full: ContentLimit[]; status: "full" };

type WritingDb = TransactionClient;

/** What the model calls of each of these came to, whenever each call was saved. */
async function readCalls(ids: readonly string[], client: WritingDb): Promise<Map<string, number>> {
  const sums = await client
    .select({
      costUsd: sum(tables.aiCalls.costUsd).mapWith(Number),
      id: tables.aiCalls.contentWritingId,
    })
    .from(tables.aiCalls)
    .where(matching.aiCalls({ contentWritingId: { in: [...ids] } }))
    .groupBy(tables.aiCalls.contentWritingId);

  return new Map(sums.flatMap(({ costUsd, id }) => (id ? [[id, costUsd ?? 0] as const] : [])));
}

type CostedRow = Pick<ContentWriting, "forecastUsd" | "id" | "state">;

/**
 * What each piece costs, by its id: its own calls once it's over, and what's set aside for it until then. Never
 * written down, since a call is saved in its own time and one saved late still counts.
 */
export async function readCosts(
  rows: readonly CostedRow[],
  client: WritingDb = db,
): Promise<Map<string, number>> {
  const calls = await readCalls(
    rows.map(({ id }) => id),
    client,
  );

  return new Map(
    rows.map(({ forecastUsd, id, state }) => {
      const paid = calls.get(id) ?? 0;
      return [id, state === "writing" ? Math.max(forecastUsd, paid) : paid];
    }),
  );
}

export async function readSpent(
  { since, where: { payer, piece, subscriptionId } }: Pick<ContentLimit, "since" | "where">,
  client: WritingDb = db,
): Promise<number> {
  const rows = await client.query.contentWritings.findMany({
    columns: { forecastUsd: true, id: true, state: true },
    where: {
      ...(since && { createdAt: { gte: since } }),
      ...(payer && { payer }),
      ...(piece && { piece }),
      ...(subscriptionId && { subscriptionId }),
    },
  });

  const costs = await readCosts(rows, client);
  return sumOf([...costs.values()]);
}

async function findFullLimits({
  db: client,
  forecast,
  limits,
}: {
  db: WritingDb;
  forecast: number;
  limits: readonly ContentLimit[];
}): Promise<ContentLimit[]> {
  const spent = await Promise.all(limits.map((limit) => readSpent(limit, client)));
  return limits.filter(({ limitUsd }, index) => (spent[index] ?? 0) + forecast > limitUsd);
}

const OUTLINE_USD = 1.5;
/** A question that's heard has pictures to draw and lines to voice. */
const HEARD_QUESTIONS_USD = 0.35;

type Forecast = { minutes?: number; piece: ContentPiece; stage?: ContentStage | null };

/** Three language bands before the first lesson. The outline has no lesson minutes. */
function forecastPiece({ minutes, piece, stage }: Forecast): number {
  if (piece === "questions" && stage === "firstReaders") {
    return HEARD_QUESTIONS_USD;
  }

  return piece === "languageLesson" && minutes === 0 ? OUTLINE_USD : FORECAST_USD[piece];
}

export function forecastItems(
  items: readonly (Pick<WantedItem, "pieces"> & { minutes?: number })[],
): number {
  return sumOf(
    items.flatMap(({ pieces, minutes }) =>
      pieces.map((piece) => forecastPiece({ minutes, piece })),
    ),
  );
}

/** The limits these pieces don't fit in. A claim asks again, under the payer's lock. */
export function listFullLimits({
  payment: { limits },
  pieces,
}: {
  payment: ContentPayment;
  pieces: readonly ContentPiece[];
}): Promise<ContentLimit[]> {
  return findFullLimits({
    db,
    forecast: sumOf(pieces.map((piece) => FORECAST_USD[piece])),
    limits,
  });
}

type TakenRow = Pick<
  ContentWriting,
  "id" | "itemId" | "language" | "minutes" | "piece" | "set" | "stage" | "state"
>;

/**
 * The row somebody has of a piece. A set of questions that's over is nobody's: the next one is another row, with a
 * payer and a cost of its own.
 */
function findTaken({
  item,
  piece,
  taken,
}: {
  item: WritingKey;
  piece: ContentPiece;
  taken: readonly TakenRow[];
}): { before: TakenRow | undefined; set: number } {
  const same = taken.filter(
    (one) =>
      one.itemId === item.itemId &&
      one.language === item.language &&
      one.piece === piece &&
      one.stage === item.stage,
  );

  return piece === "questions"
    ? {
        before: same.find(({ state }) => state === "writing"),
        set: Math.max(0, ...same.map(({ set }) => set)) + 1,
      }
    : { before: same[0], set: 1 };
}

/**
 * Takes a whole unit for one payer, or none of it: what nobody has of it is set aside under the payer's lock
 * before anything is spent. What somebody else is writing is left to them.
 */
export async function claimWriting({
  canWait,
  items,
  payment: { limits, organizationId, payer, subscriptionId },
}: {
  canWait: boolean;
  items: readonly WantedItem[];
  payment: ContentPayment;
}): Promise<Claim> {
  // Everyone who spends from one pot takes its lock, so two never take the last of it.
  const lock = payer === "contract" ? subscriptionId : payer;

  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtextextended(${`content:${lock}`}, 0))::text`,
    );

    const taken = await tx.query.contentWritings.findMany({
      columns: {
        id: true,
        itemId: true,
        language: true,
        minutes: true,
        piece: true,
        set: true,
        stage: true,
        state: true,
      },
      where: { itemId: { in: items.map(({ itemId }) => itemId) } },
    });

    const wanted = items.flatMap(({ isAgain, pieces, ...item }) =>
      pieces.map((piece) => {
        const { before, set } = findTaken({ item, piece, taken });
        return { before, isAgain, row: { ...item, piece, set } };
      }),
    );

    const free = wanted.flatMap(({ before, row }) => (before ? [] : [row]));

    const stopped = wanted.flatMap(({ before, isAgain }) =>
      before && before.state !== "writing" && isAgain ? [before] : [],
    );

    if (free.length + stopped.length === 0) {
      return { status: "taken" };
    }

    const forecast = sumOf([...free, ...stopped].map((row) => forecastPiece(row)));

    const full = await findFullLimits({ db: tx, forecast, limits });

    if (full.length > 0) {
      return { full, status: "full" };
    }

    // Another payer holds another lock, so two may still reach the same row. One of them gets it.
    const claimed =
      free.length > 0
        ? await tx
            .insert(tables.contentWritings)
            .values(
              free.map((row) => ({
                ...row,
                canWait,
                forecastUsd: forecastPiece(row),
                organizationId,
                payer,
                subscriptionId,
              })),
            )
            .onConflictDoNothing()
            .returning({
              itemId: tables.contentWritings.itemId,
              language: tables.contentWritings.language,
              stage: tables.contentWritings.stage,
            })
        : [];

    // What the tries before it cost still counts, beside what this one may.
    const paid = await readCalls(
      stopped.map(({ id }) => id),
      tx,
    );

    for (const { id, minutes, piece, stage } of stopped) {
      // oxlint-disable-next-line no-await-in-loop -- One transaction has one connection.
      await tx
        .update(tables.contentWritings)
        .set({
          endedAt: null,
          forecastUsd: (paid.get(id) ?? 0) + forecastPiece({ minutes, piece, stage }),
          state: "writing",
          tries: 0,
        })
        .where(eq(tables.contentWritings.id, id))
        .returning({ id: tables.contentWritings.id })
        .then(foundRow);
    }

    const reopened = stopped.map(({ itemId, language, stage }) => ({ itemId, language, stage }));
    const runs = new Map([...claimed, ...reopened].map((key) => [key.itemId, key]));
    return runs.size === 0 ? { status: "taken" } : { runs: [...runs.values()], status: "claimed" };
  });
}
