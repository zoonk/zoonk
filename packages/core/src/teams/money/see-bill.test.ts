import { randomUUID } from "node:crypto";
import { type BrandChargeWork, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { startPaying } from "../_test-utils/paying-team";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type TeamsCapability } from "../access/define-teams-capability";
import { runTeamsCapability } from "../access/run-teams-capability";
import { finishWaiting } from "../work/finish-waiting";
import { setAiLimit, switchUse } from "./change-ai";
import { seeAi, seeBill } from "./see-bill";

function run({
  as,
  capability,
  sent = {},
  world,
}: {
  as: Persona;
  capability: TeamsCapability;
  sent?: Record<string, unknown>;
  world: TeamsWorld;
}) {
  return world.as(as, () => runTeamsCapability({ capability, company: world.address, sent }));
}

async function payingWorld() {
  const world = await makeTeamsWorld({ isPaid: false });
  await startPaying(world, { country: "BR" });
  return world;
}

async function use(
  organizationId: string,
  uses: readonly { amountMicros: bigint; work: BrandChargeWork }[],
) {
  const { id: periodId } = foundRow(
    await db.query.brandPeriods.findFirst({ where: { organizationId } }),
  );

  await db
    .insert(tables.brandCharges)
    .values(
      uses.map((used) => ({
        ...used,
        kind: "ai" as const,
        occurredAt: new Date(),
        organizationId,
        periodId,
        sourceKey: randomUUID(),
      })),
    );
}

describe("what a company pays", () => {
  it("shows one number for the AI on the bill and where AI is, whose parts add up to it", async () => {
    const world = await payingWorld();
    // Each of the first three is worth a fraction of a cent more than it shows.
    await use(world.organizationId, [
      { amountMicros: 99_999n, work: "call" },
      { amountMicros: 9999n, work: "chat" },
      { amountMicros: 9999n, work: "help" },
      { amountMicros: 600_000n, work: "newLesson" },
    ]);

    const [bill, ai] = await Promise.all([
      run({ as: "victor", capability: seeBill, world }),
      run({ as: "maya", capability: seeAi, world }),
    ]);

    const kinds = { call: 49, chat: 4, help: 4, newLesson: 302 };

    expect(bill).toMatchObject({
      data: { currency: "brl", month: { ai: { cents: 359, kinds } }, plan: { kind: "card" } },
      status: "ready",
    });

    expect(ai).toMatchObject({ data: { aiCents: 359, currency: "brl", kinds } });
  });

  it("doesn't say what AI was for below five people", async () => {
    const world = await payingWorld();
    await use(world.organizationId, [{ amountMicros: 10_000n, work: "chat" }]);

    await world.db
      .delete(tables.teamsStays)
      .where(
        matching.teamsStays({
          personId: { notIn: [world.people.victor.id, world.people.nina.id] },
        }),
      );

    await expect(run({ as: "victor", capability: seeBill, world })).resolves.toMatchObject({
      data: { month: { ai: { cents: 5, kinds: null } } },
    });
  });

  it("adds only the AI that goes past what a contract has inside its price", async () => {
    const world = await payingWorld();
    await use(world.organizationId, [{ amountMicros: 1_000_000n, work: "newLesson" }]);

    const period = foundRow(
      await db.query.brandPeriods.findFirst({ where: { organizationId: world.organizationId } }),
    );

    await db
      .insert(tables.organizationContracts)
      .values({
        aiInside: true,
        aiInsideUpTo: 300n,
        currency: "BRL",
        organizationId: world.organizationId,
        price: 1900n,
        priceUnit: "personMonth",
        product: "teams",
        state: "agreed",
        subscriptionId: period.subscriptionId,
      });

    const seen = await run({ as: "victor", capability: seeBill, world });
    const { month } = seeBill.output.parse(seen.status === "ready" ? seen.data : null);

    expect(month?.ai.cents).toBe(500);
    expect(month?.totalCents).toBe((month?.people.cents ?? 0) + 200);
  });

  it("says the limit is full once nothing new fits, a little before all of it is spent", async () => {
    const world = await payingWorld();

    await run({ as: "victor", capability: setAiLimit, sent: { limitCents: 5000 }, world });

    // 50 reais are 10 dollars here, and a chat needs 10 cents.
    const isFullAt = async (settledMicros: bigint) => {
      await db
        .update(tables.brandPeriods)
        .set({ settledMicros })
        .where(eq(tables.brandPeriods.organizationId, world.organizationId));

      const seen = await run({ as: "maya", capability: seeAi, world });
      return seeAi.output.parse(seen.status === "ready" ? seen.data : null).isLimitFull;
    };

    await expect(isFullAt(9_800_000n)).resolves.toBe(false);
    await expect(isFullAt(9_950_000n)).resolves.toBe(true);
  });

  it("lets whoever runs it spend less, and only an owner spend more", async () => {
    const world = await payingWorld();

    const limit = (as: Persona, limitCents: number | null) =>
      run({ as, capability: setAiLimit, sent: { limitCents }, world });

    const calls = (as: Persona, on: boolean) =>
      run({ as, capability: switchUse, sent: { on, what: "calls" }, world });

    const refused = { reason: "ownersOnly", status: "refused" };

    await expect(limit("maya", 5000)).resolves.toMatchObject({ status: "ready" });
    await expect(limit("maya", 6000)).resolves.toStrictEqual(refused);
    await expect(limit("maya", null)).resolves.toStrictEqual(refused);
    await expect(limit("victor", null)).resolves.toMatchObject({ status: "ready" });

    await expect(calls("maya", false)).resolves.toMatchObject({ status: "ready" });
    await expect(calls("maya", true)).resolves.toStrictEqual(refused);
    await expect(calls("victor", true)).resolves.toMatchObject({ status: "ready" });
  });
});

describe(finishWaiting, () => {
  it("finishes the work that waited only for a practice nobody can do anymore", async () => {
    const world = await makeTeamsWorld();
    const { db: client, organizationId, refunds } = world;

    const situation = foundRow(
      await client
        .insert(tables.teamsSituations)
        .values({ channels: ["phone", "chat"], language: "en", page: {}, title: "Diane" })
        .returning(),
    );

    await client
      .update(tables.teamsTrainings)
      .set({ mark: null, policyHash: null, situationId: situation.id })
      .where(eq(tables.teamsTrainings.id, refunds.trainingId));

    await client
      .delete(tables.teamsEditions)
      .where(eq(tables.teamsEditions.trainingId, refunds.trainingId));

    const workId = refunds.workOf("noah");

    await client
      .update(tables.teamsWorks)
      .set({ taughtOn: new Date() })
      .where(eq(tables.teamsWorks.id, workId));

    const readDone = async () => {
      await finishWaiting({ organizationId });

      const works = await client.query.teamsWorks.findMany({
        where: { doneOn: { isNotNull: true } },
      });

      return works.map(({ id }) => id);
    };

    await expect(readDone()).resolves.toStrictEqual([]);

    await client.update(tables.teamsCompanies).set({ callsOn: false, chatsOn: false });

    await expect(readDone()).resolves.toStrictEqual([workId]);
  });
});
