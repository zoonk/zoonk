import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { type PageCheck, type TransactionClient, db, eq, matching, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";

/**
 * A check takes about a second. One this late counts as lost, so whoever waits for it runs it.
 *
 * @internal
 */
export const LATE_CHECK_MS = 5000;

const POLL_MS = 200;

/**
 * A change to someone's own page, which may have to wait for a check. `about` is what it decides, so
 * the owner's last choice about each thing stands, whatever order the checks end in. The same change
 * sent again has the same `key`, and follows the check the first one started.
 */
export type PageChange = { about: readonly string[]; key: string; userId: string };

function toDigest(value: unknown): string {
  return createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

export function toPageChange({
  about,
  input,
  userId,
}: Pick<PageChange, "about" | "userId"> & { input: unknown }): PageChange {
  return { about, key: toDigest([about, input]), userId };
}

/** Null once it was made, or once later ones decided everything it was about. */
export async function findWaitingChange(
  { key, userId }: PageChange,
  client: TransactionClient = db,
): Promise<PageCheck | null> {
  const row = await client.query.pageChecks.findFirst({ where: { key, userId } });
  return row ?? null;
}

/** Under the owner's lock, in every write: what it decides is no longer up to an earlier one. */
export async function overtakeWaiting(
  tx: TransactionClient,
  { about, key, userId }: PageChange,
): Promise<void> {
  const earlier = await tx.query.pageChecks.findMany({
    where: { about: { arrayOverlaps: [...about] }, key: { ne: key }, userId },
  });

  await Promise.all(
    earlier.map((row) => {
      const left = row.about.filter((thing) => !about.includes(thing));
      const where = matching.pageChecks({ key: row.key, userId });

      return left.length > 0
        ? tx.update(tables.pageChecks).set({ about: left }).where(where)
        : tx.delete(tables.pageChecks).where(where);
    }),
  );
}

/** It's made, or it can't be. */
export async function endWaiting(
  tx: TransactionClient,
  { key, userId }: PageChange,
): Promise<void> {
  await tx.delete(tables.pageChecks).where(matching.pageChecks({ key, userId }));
}

/** Nothing the owner asked before this happens anymore, such as when staff take the page down. */
export async function dropWaiting(tx: TransactionClient, userId: string): Promise<void> {
  await tx.delete(tables.pageChecks).where(eq(tables.pageChecks.userId, userId));
}

function isLate({ startedAt }: PageCheck): boolean {
  return Date.now() - startedAt.getTime() >= LATE_CHECK_MS;
}

/** Before the work that finds what to check, so a change sent after this one overtakes it already. */
export async function claimChange(tx: TransactionClient, change: PageChange): Promise<void> {
  const { about, key, userId } = change;
  await overtakeWaiting(tx, change);

  await tx
    .insert(tables.pageChecks)
    .values({
      about: [...about],
      checkId: randomUUID(),
      key,
      startedAt: new Date(),
      subject: "",
      userId,
    })
    .onConflictDoNothing();
}

/** `mine`: whoever asked runs it. `theirs`: the same change sent before is running it. */
export type AskedCheck =
  | { checkId: string; status: "mine" }
  | { checkId: string; status: "theirs" }
  | { refused: boolean[]; status: "answered" };

/**
 * Under the owner's lock, so the same change sent twice is checked once. Whoever takes over a late
 * check keeps its `checkId`, which is what the check is paid for by.
 */
export async function askForCheck(
  tx: TransactionClient,
  { change: { about, key, userId }, subject }: { change: PageChange; subject: unknown },
): Promise<AskedCheck> {
  const digest = toDigest(subject);
  const waiting = await tx.query.pageChecks.findFirst({ where: { key, userId } });

  const same = waiting?.subject === digest ? waiting : null;

  if (same?.refused) {
    return { refused: same.refused, status: "answered" };
  }

  if (same && !isLate(same)) {
    return { checkId: same.checkId, status: "theirs" };
  }

  const checkId = same?.checkId ?? randomUUID();
  const now = new Date();
  const asked = { about: [...about], checkId, refused: null, startedAt: now, subject: digest };

  await tx
    .insert(tables.pageChecks)
    .values({ ...asked, key, userId })
    .onConflictDoUpdate({ set: asked, target: [tables.pageChecks.userId, tables.pageChecks.key] });

  // What a crashed run left. No request lasts a day.
  await tx
    .delete(tables.pageChecks)
    .where(
      matching.pageChecks({ startedAt: { lt: new Date(now.getTime() - MS_PER_DAY) }, userId }),
    );

  return { checkId, status: "mine" };
}

/** Whoever follows this check reads its answer here. */
async function answerCheck({
  checkId,
  refused,
  userId,
}: {
  checkId: string;
  refused: boolean[];
  userId: string;
}): Promise<void> {
  await db
    .update(tables.pageChecks)
    .set({ refused })
    .where(matching.pageChecks({ checkId, userId }));
}

/** Runs a check that's `mine`. One that ends without an answer is late at once, for the next to run. */
export async function runOwnCheck<Result>({
  check,
  checkId,
  toAnswer,
  userId,
}: {
  check: () => Promise<Result>;
  checkId: string;
  /** Null when it has no answer, such as when they're out of checks for today. */
  toAnswer: (result: Result) => boolean[] | null;
  userId: string;
}): Promise<Result> {
  let answer: boolean[] | null = null;

  try {
    const result = await check();
    answer = toAnswer(result);
    return result;
  } finally {
    await (answer
      ? answerCheck({ checkId, refused: answer, userId })
      : db
          .update(tables.pageChecks)
          .set({ startedAt: new Date(Date.now() - LATE_CHECK_MS) })
          .where(matching.pageChecks({ checkId, userId })));
  }
}

/** Waits while somebody else's check is still running, until it has an answer, is gone or is late. */
export async function followCheck(change: PageChange, checkId: string): Promise<void> {
  const waiting = await findWaitingChange(change);

  if (waiting?.checkId === checkId && !waiting.refused && !isLate(waiting)) {
    await setTimeout(POLL_MS);
    await followCheck(change, checkId);
  }
}
