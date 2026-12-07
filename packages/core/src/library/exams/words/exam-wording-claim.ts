import { setTimeout as wait } from "node:timers/promises";
import { prisma } from "@zoonk/db";
import { logError } from "@zoonk/utils/logger";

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
    prisma.examBlueprintWords.updateMany({
      data: { wordingOwner: owner },
      where: {
        ...pair,
        OR: [
          { wordingOwner: null },
          { wordingOwner: owner },
          { updatedAt: { lt: new Date(Date.now() - CLAIM_ABANDONED_MS) } },
        ],
      },
    });

  let acquired = await claim();

  while (!acquired.count) {
    // oxlint-disable-next-line no-await-in-loop -- A deleted exam has no owner left to join.
    if (!(await prisma.examBlueprintWords.count({ where: pair }))) {
      return false;
    }
    // oxlint-disable-next-line no-await-in-loop -- Wait between claims without occupying a connection.
    await wait(JOIN_DELAY_MS);
    // oxlint-disable-next-line no-await-in-loop -- The next claim observes the previous owner's commit.
    acquired = await claim();
  }

  const heartbeat = setInterval(() => {
    void prisma.examBlueprintWords
      .updateMany({ data: { updatedAt: new Date() }, where: owned })
      .catch((error: unknown) => logError("Exam wording claim renewal failed", error));
  }, CLAIM_HEARTBEAT_MS);

  try {
    const result = await work();
    await prisma.examBlueprintWords.updateMany({ data: { wordingOwner: null }, where: owned });
    return result;
  } finally {
    clearInterval(heartbeat);
  }
}

/** Only the owner whose final attempt failed can close its claim. */
export async function finishFailedExamWording(owner: string, unusable: boolean) {
  const rows = await prisma.examBlueprintWords.updateManyAndReturn({
    data: { wordingOwner: null, ...(unusable && { wordingFailedAt: new Date() }) },
    select: { examBlueprintId: true, language: true },
    where: { wordingOwner: owner },
  });

  for (const row of rows) {
    if (unusable) {
      logError("Exam wording was refused or failed validation after its final attempt", row);
    }
  }
}
