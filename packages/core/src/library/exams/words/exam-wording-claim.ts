import { setTimeout as wait } from "node:timers/promises";
import { countRows, or, prisma } from "@zoonk/db";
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
  const owned = { ...pair, wordingOwner: owner };

  const claim = () =>
    prisma.orm.public.ExamBlueprintWords.where(pair)
      .where((words) =>
        or(
          words.wordingOwner.isNull(),
          words.wordingOwner.eq(owner),
          words.updatedAt.lt(new Date(Date.now() - CLAIM_ABANDONED_MS)),
        ),
      )
      .updateAndCount({ wordingOwner: owner });

  let acquired = await claim();

  while (!acquired) {
    // oxlint-disable-next-line no-await-in-loop -- A deleted exam has no owner left to join.
    if (!(await countRows(prisma.orm.public.ExamBlueprintWords.where(pair)))) {
      return false;
    }
    // oxlint-disable-next-line no-await-in-loop -- Wait between claims without occupying a connection.
    await wait(JOIN_DELAY_MS);
    // oxlint-disable-next-line no-await-in-loop -- The next claim observes the previous owner's commit.
    acquired = await claim();
  }

  const heartbeat = setInterval(() => {
    void prisma.orm.public.ExamBlueprintWords.where(owned)
      .updateAndCount({ updatedAt: new Date() })
      .catch((error: unknown) => logWarning("Exam wording claim renewal failed", error));
  }, CLAIM_HEARTBEAT_MS);

  try {
    const result = await work();
    await prisma.orm.public.ExamBlueprintWords.where(owned).updateAndCount({ wordingOwner: null });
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
  const rows = await prisma.orm.public.ExamBlueprintWords.where({ wordingOwner: owner })
    .select("examBlueprintId", "language")
    .updateAll({ wordingOwner: null, ...(unusable && { wordingFailedAt: new Date() }) });

  for (const row of rows) {
    if (unusable) {
      reportFailure("Exam wording was refused or failed validation after its final attempt", {
        tags: { "exam.id": row.examBlueprintId, "exam.language": row.language },
      });
    }
  }

  const states = await Promise.all(rows.map((row) => loadMissing(row, prisma)));
  return states.length > 0 && states.every((state) => state !== null && owesOnlyPartNames(state));
}
