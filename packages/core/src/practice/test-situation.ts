import "server-only";
import { db, eq, matching, tables } from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { z } from "zod";
import { toWorkKey } from "../brands/billing/_utils/bill-amounts";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { defineTeamsChange } from "../teams/access/define-teams-capability";
import { systemDb } from "../teams/access/system-db";
import { notThere, refuse } from "../teams/access/teams-answer";
import { holdForCompany } from "../teams/money/hold-for-company";
import { wasTriedEnough } from "../teams/money/tried-enough";
import { HOLD_REASONS } from "./_utils/hold-reasons";
import { type PracticeTestResult, planSelfTest } from "./self-test";
import { hashPage, lockSituation, putInUse, readTest, readWritten } from "./situations";

type AskedTest = { hash: string; organizationId: string; situationId: string };

export const askSituationTest = defineTeamsChange({
  input: z.strictObject({ situationId: uuidSchema() }),
  name: "askSituationTest",
  needs: "writes",
  output: z.object({ situationId: uuidSchema() }),
  reach: "company",
  run: async ({ actor, db: client, now, tx }, { situationId }) => {
    const { organizationId, userId } = actor;
    const situation = await client.query.teamsSituations.findFirst({ where: { id: situationId } });

    if (!situation) {
      return notThere();
    }

    const page = readWritten(situation);
    const isInUse = situation.state === "ready" && situation.editedPage === null;

    // The same words would get the same answer, so they're never paid for twice.
    if (isInUse || readTest({ ...situation, page })) {
      return refuse("tested");
    }

    if (
      await wasTriedEnough(tx, {
        about: `chatTest:${situationId}`,
        now,
        organizationId,
        work: "practice",
      })
    ) {
      return refuse("triedToday");
    }

    const hash = hashPage(page);

    const asked = `${situationId}:${hash}`;

    // One that ended with no result gets a hold of its own, so it's never paid from one given back. Two presses at
    // once count the same tries, so they share one.
    const tries = await tx.$count(
      tables.brandHolds,
      matching.brandHolds({
        organizationId,
        settledAt: { isNotNull: true },
        workKey: { like: `${toWorkKey("practice", `chatTest:${asked}:`)}%` },
      }),
    );

    const held = await holdForCompany(tx, {
      id: `${asked}:${tries}`,
      now,
      organizationId,
      what: "chatTest",
    });

    if (held.status !== "held") {
      return refuse(HOLD_REASONS[held.status]);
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

export async function planSituationTest({
  hash,
  organizationId,
  situationId,
}: AskedTest): Promise<(ReturnType<typeof planSelfTest> & { language: string }) | null> {
  const situation = await systemDb(db, organizationId).query.teamsSituations.findFirst({
    where: { id: situationId },
  });

  const page = situation && readWritten(situation);

  return page && hashPage(page) === hash
    ? { ...planSelfTest(page), language: situation.language }
    : null;
}

/** Whether it says something of the page as it is now: a company pays for no other. */
export async function saveSituationTest({
  hash,
  organizationId,
  result,
  situationId,
}: AskedTest & { result: PracticeTestResult }): Promise<boolean> {
  return db.transaction(async (tx) => {
    const client = systemDb(tx, organizationId);
    const situation = await lockSituation(client, { id: situationId, now: new Date() });
    const page = situation && readWritten(situation);

    if (!page || hashPage(page) !== hash) {
      return false;
    }

    await client
      .update(tables.teamsSituations)
      .set({ test: result, testedHash: hash, ...(result.problems.length === 0 && putInUse(page)) })
      .where(eq(tables.teamsSituations.id, situationId));

    return true;
  });
}
