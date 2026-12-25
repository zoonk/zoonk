import { setTimeout as wait } from "node:timers/promises";
import { type Filter, db, eq, matching, tables } from "@zoonk/db";
import { logWarning, reportFailure } from "@zoonk/utils/logger";
import { loadMissing, owesOnlyPartNames } from "./exam-wording-input";

const CLAIM_HEARTBEAT_MS = 30_000;
const CLAIM_ABANDONED_MS = 300_000;
const JOIN_DELAY_MS = 500;
type Pair = { examBlueprintId: string; language: string };

export async function withExamWordingClaim(
  pair: Pair,
  owner: string,
  work: () => Promise<boolean>,
) {
  const owned = { ...pair, wordingOwner: owner } satisfies Filter<"examBlueprintWords">;

  const claim = () =>
    db
      .update(tables.examBlueprintWords)
      .set({ wordingOwner: owner })
      .where(
        matching.examBlueprintWords({
          ...pair,
          OR: [
            { wordingOwner: { isNull: true } },
            { wordingOwner: owner },
            { updatedAt: { lt: new Date(Date.now() - CLAIM_ABANDONED_MS) } },
          ],
        }),
      );

  let acquired = await claim();

  while (!acquired.rowCount) {
    // oxlint-disable-next-line no-await-in-loop -- A deleted exam has no owner left to join.
    if (!(await db.$count(tables.examBlueprintWords, matching.examBlueprintWords(pair)))) {
      return false;
    }
    // oxlint-disable-next-line no-await-in-loop -- Wait between claims without occupying a connection.
    await wait(JOIN_DELAY_MS);
    // oxlint-disable-next-line no-await-in-loop -- The next claim observes the previous owner's commit.
    acquired = await claim();
  }

  const heartbeat = setInterval(() => {
    void db
      .update(tables.examBlueprintWords)
      .set({ updatedAt: new Date() })
      .where(matching.examBlueprintWords(owned))
      .catch((error: unknown) => logWarning("Exam wording claim renewal failed", error));
  }, CLAIM_HEARTBEAT_MS);

  try {
    const result = await work();

    await db
      .update(tables.examBlueprintWords)
      .set({ wordingOwner: null })
      .where(matching.examBlueprintWords(owned));

    return result;
  } finally {
    clearInterval(heartbeat);
  }
}

/**
 * Only the owner whose final attempt failed can close its claim. True when its exams already read
 * whole without what it couldn't write, so whoever asked can carry on.
 */
export async function finishFailedExamWording(owner: string, unusable: boolean): Promise<boolean> {
  const rows = await db
    .update(tables.examBlueprintWords)
    .set({ wordingOwner: null, ...(unusable && { wordingFailedAt: new Date() }) })
    .where(eq(tables.examBlueprintWords.wordingOwner, owner))
    .returning({
      examBlueprintId: tables.examBlueprintWords.examBlueprintId,
      language: tables.examBlueprintWords.language,
    });

  for (const row of rows) {
    if (unusable) {
      reportFailure("Exam wording was refused or failed validation after its final attempt", {
        tags: { "exam.id": row.examBlueprintId, "exam.language": row.language },
      });
    }
  }

  const states = await Promise.all(rows.map((row) => loadMissing(row, db)));
  return states.length > 0 && states.every((state) => state !== null && owesOnlyPartNames(state));
}
