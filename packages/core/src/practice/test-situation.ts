import "server-only";
import { prisma } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toWorkKey } from "../brands/billing/_utils/bill-amounts";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { defineTeamsChange } from "../teams/access/define-teams-capability";
import { systemDb } from "../teams/access/system-db";
import { notThere, refuse } from "../teams/access/teams-answer";
import { holdForCompany } from "../teams/money/hold-for-company";
import { HOLD_REFUSALS } from "./_utils/hold-refusals";
import { type PracticeTestResult, planSelfTest } from "./self-test";
import { hashPage, lockSituation, putInUse, readTest, readWritten } from "./situations";

type AskedTest = { hash: string; organizationId: string; situationId: string };

/** Has a page play itself before anybody gets it. Asked again for the same words, it's the same test. */
export const askSituationTest = defineTeamsChange({
  input: z.strictObject({ situationId: uuidSchema() }),
  name: "askSituationTest",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db, now, tx }, { situationId }) => {
    const { organizationId, userId } = actor;
    const situation = await db.teamsSituation.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    const page = readWritten(situation);
    const isInUse = situation.state === "ready" && situation.editedPage === null;

    // The same words would get the same answer, so they're never paid for twice.
    if (isInUse || readTest({ ...situation, page })) {
      return refuse("tested");
    }

    const hash = hashPage(page);

    const asked = `${situationId}:${hash}`;

    // One that ended with no result gets a hold of its own, so it's never paid from one given back. Two presses at
    // once count the same tries, so they share one.
    const tries = await tx.brandHold.count({
      where: {
        organizationId,
        settledAt: { not: null },
        workKey: { startsWith: toWorkKey("practice", `chatTest:${asked}:`) },
      },
    });

    const held = await holdForCompany(tx, {
      id: `${asked}:${tries}`,
      now,
      organizationId,
      what: "chatTest",
    });

    if (held.status !== "held") {
      return refuse(HOLD_REFUSALS[held.status]);
    }

    await oweFollowUps({
      db: tx,
      followUps: [
        {
          input: { hash, holdId: held.holdId, job: "testSituation", organizationId, situationId },
          kind: "teams",
        },
      ],
      userId,
    });

    return { aboutId: situationId, after: { asked: true }, before: null, output: { situationId } };
  },
  tool: false,
});

/** The chats to play, or nothing when somebody changed the page since. */
export async function planSituationTest({
  hash,
  organizationId,
  situationId,
}: AskedTest): Promise<(ReturnType<typeof planSelfTest> & { language: string }) | null> {
  const situation = await systemDb(prisma, organizationId).teamsSituation.findFirst({
    where: { id: situationId },
  });

  const page = situation && readWritten(situation);

  return page && hashPage(page) === hash
    ? { ...planSelfTest(page), language: situation.language }
    : null;
}

/** Keeps how it went with the page it was made with, and gives a page that passed to people. */
export async function saveSituationTest({
  hash,
  organizationId,
  result,
  situationId,
}: AskedTest & { result: PracticeTestResult }): Promise<void> {
  await prisma.$transaction(async (tx) => {
    const db = systemDb(tx, organizationId);
    const situation = await lockSituation(db, { id: situationId, now: new Date() });
    const page = situation && readWritten(situation);

    if (page && hashPage(page) === hash) {
      await db.teamsSituation.updateMany({
        data: {
          test: result,
          testedHash: hash,
          ...(result.problems.length === 0 && putInUse(page)),
        },
        where: { id: situationId },
      });
    }
  });
}
