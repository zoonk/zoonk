import { randomUUID } from "node:crypto";
import { type BrandChargeWork, prisma } from "@zoonk/db";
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
  const world = await makeTeamsWorld();
  await startPaying(world, { country: "BR" });
  return world;
}

async function use(organizationId: string, uses: Partial<Record<BrandChargeWork, bigint>>) {
  const { id: periodId } = await prisma.brandPeriod.findFirstOrThrow({ where: { organizationId } });

  await prisma.brandCharge.createMany({
    data: Object.entries(uses).map(([work, amountMicros]) => ({
      amountMicros,
      kind: "ai" as const,
      occurredAt: new Date(),
      organizationId,
      periodId,
      sourceKey: randomUUID(),
      work: work as BrandChargeWork,
    })),
  });
}

describe("what a company pays", () => {
  it("shows one number for the AI on the bill and where AI is, whose parts add up to it", async () => {
    const world = await payingWorld();
    // Each of the first three is worth a fraction of a cent more than it shows.
    await use(world.organizationId, {
      call: 99_999n,
      chat: 9999n,
      help: 9999n,
      newLesson: 600_000n,
    });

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
    await use(world.organizationId, { chat: 10_000n });

    await world.db.teamsStay.deleteMany({
      where: { personId: { notIn: [world.people.victor.id, world.people.nina.id] } },
    });

    await expect(run({ as: "victor", capability: seeBill, world })).resolves.toMatchObject({
      data: { month: { ai: { cents: 5, kinds: null } } },
    });
  });

  it("adds only the AI that goes past what a contract has inside its price", async () => {
    const world = await payingWorld();
    await use(world.organizationId, { newLesson: 1_000_000n });

    const period = await prisma.brandPeriod.findFirstOrThrow({
      where: { organizationId: world.organizationId },
    });

    await prisma.organizationContract.create({
      data: {
        aiInside: true,
        aiInsideUpTo: 300n,
        currency: "BRL",
        organizationId: world.organizationId,
        price: 1900n,
        priceUnit: "personMonth",
        product: "teams",
        state: "agreed",
        subscriptionId: period.subscriptionId,
      },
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
      await prisma.brandPeriod.updateMany({
        data: { settledMicros },
        where: { organizationId: world.organizationId },
      });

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
    const { db, organizationId, refunds } = world;

    const situation = await db.teamsSituation.create({
      data: { channels: ["phone", "chat"], language: "en", page: {}, title: "Diane" },
    });

    await db.teamsTraining.updateMany({
      data: { mark: null, policyHash: null, situationId: situation.id },
      where: { id: refunds.trainingId },
    });

    await db.teamsEdition.deleteMany({ where: { trainingId: refunds.trainingId } });

    const workId = refunds.workOf("noah");

    // With no lessons, nothing to sign and taught in person, it waits for nothing but the practice.
    await db.teamsWork.updateMany({ data: { taughtOn: new Date() }, where: { id: workId } });

    const readDone = async () => {
      await finishWaiting({ organizationId });
      const works = await db.teamsWork.findMany({ where: { doneOn: { not: null } } });
      return works.map(({ id }) => id);
    };

    await expect(readDone()).resolves.toStrictEqual([]);

    await db.teamsCompany.updateMany({ data: { callsOn: false, chatsOn: false }, where: {} });

    await expect(readDone()).resolves.toStrictEqual([workId]);
  });
});
