import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { listCharges } from "../../_test-utils/company-learner";
import { chargeHold } from "../../brands/billing/charges";
import { settleHold } from "../../brands/billing/holds";
import { payingTeam, readMonth } from "../_test-utils/paying-team";
import { makeCompany } from "../_test-utils/teams-world";
import { hasLivePlan } from "../has-live-plan";
import { DATED_TIMES, PERSON_DAY } from "./_utils/teams-plan";
import { holdForCompany, isOn } from "./hold-for-company";

type Asked = Omit<Parameters<typeof holdForCompany>[1], "id"> & { id?: string };

function hold({ id = randomUUID(), ...asked }: Asked) {
  return db.transaction((tx) => holdForCompany(tx, { ...asked, id }));
}

async function holdId(asked: Asked): Promise<string> {
  const held = await hold(asked);

  if (held.status !== "held") {
    throw new Error(`Refused: ${held.status}`);
  }

  return held.holdId;
}

function charge(id: string, micros: number) {
  return db.transaction((tx) =>
    chargeHold(tx, {
      holdId: id,
      kind: "ai",
      micros,
      occurredAt: new Date(),
      sourceKey: randomUUID(),
    }),
  );
}

describe("a company's money for AI", () => {
  it("bills each call of a practice until it ends, and says what it was for", async () => {
    const { organizationId } = await payingTeam();
    const id = await holdId({ organizationId, what: "chat" });
    await charge(id, 10_000);
    await charge(id, 15_000);

    await expect(readMonth(organizationId)).resolves.toMatchObject({
      reservedMicros: 75_000n,
      settledMicros: 25_000n,
    });

    await settleHold(id);
    await charge(await holdId({ organizationId, what: "call" }), 90_000);
    await charge(await holdId({ organizationId, what: "help" }), 2000);
    await charge(await holdId({ organizationId, what: "newLesson" }), 500_000);

    const charges = await listCharges(organizationId);

    expect(charges.map(({ amountMicros, work }) => [work, amountMicros])).toStrictEqual([
      ["chat", 10_000n],
      ["chat", 15_000n],
      ["call", 90_000n],
      ["help", 2000n],
      ["newLesson", 500_000n],
    ]);
  });

  it("starts nothing the company turned off, and lets what's going on finish", async () => {
    const { db: client, organizationId } = await payingTeam();
    await client.update(tables.teamsCompanies).set({ callsOn: false, helpOn: false });

    await expect(hold({ organizationId, what: "call" })).resolves.toStrictEqual({ status: "off" });
    await expect(hold({ organizationId, what: "help" })).resolves.toStrictEqual({ status: "off" });
    await expect(hold({ organizationId, what: "chat" })).resolves.toMatchObject({ status: "held" });

    await expect(hold({ organizationId, started: true, what: "help" })).resolves.toMatchObject({
      status: "held",
    });

    await expect(isOn(organizationId, "calls")).resolves.toBe(false);
    await expect(isOn(organizationId, "chats")).resolves.toBe(true);
  });

  it("counts a limit set in reais in reais, and one of two takes the last of it", async () => {
    const { organizationId } = await payingTeam({ country: "BR", limit: 1 });
    // R$1 is $0.20: room for two chats at ten cents each.
    await holdId({ organizationId, what: "chat" });

    const both = await Promise.all([
      hold({ organizationId, what: "chat" }),
      hold({ organizationId, what: "chat" }),
    ]);

    expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["full", "held"]);
  });

  it("starts what has a date on a full limit, and bills it above", async () => {
    const { organizationId } = await payingTeam({ limit: 1 });
    await charge(await holdId({ organizationId, what: "chat" }), 1_000_000);

    await expect(hold({ organizationId, what: "chat" })).resolves.toStrictEqual({ status: "full" });

    await charge(await holdId({ mustStart: true, organizationId, what: "chat" }), 30_000);

    await expect(readMonth(organizationId)).resolves.toMatchObject({ settledMicros: 1_030_000n });
  });

  it.each(["chat", "help"] as const)(
    "gives one person the last %s of their day once, and nobody else less",
    async (what) => {
      const { organizationId } = await payingTeam();
      const userId = randomUUID();
      const asked = { organizationId, userId, what };

      const first = foundRow(
        await db.query.brandHolds.findFirst({ where: { id: await holdId(asked) } }),
      );

      // The first, and as many more as leave room for one.
      await db
        .insert(tables.brandHolds)
        .values(
          Array.from({ length: PERSON_DAY[what] - 2 }, () => ({
            heldMicros: 0,
            organizationId,
            periodId: first.periodId,
            userId,
            workKey: first.workKey.replace(/[^:]+$/u, randomUUID()),
          })),
        );

      const both = await Promise.all([hold(asked), hold(asked)]);

      expect(both.map(({ status }) => status).toSorted()).toStrictEqual(["held", "personFull"]);

      // What a law or a date asks for still starts, and not all day.
      await expect(hold({ ...asked, mustStart: true })).resolves.toMatchObject({ status: "held" });

      await db
        .insert(tables.brandHolds)
        .values(
          Array.from({ length: PERSON_DAY[what] * (DATED_TIMES - 1) }, () => ({
            heldMicros: 0,
            organizationId,
            periodId: first.periodId,
            userId,
            workKey: first.workKey.replace(/[^:]+$/u, randomUUID()),
          })),
        );

      await expect(hold({ ...asked, mustStart: true })).resolves.toStrictEqual({
        status: "personFull",
      });

      await expect(hold({ ...asked, userId: randomUUID() })).resolves.toMatchObject({
        status: "held",
      });

      await expect(
        hold({ ...asked, now: new Date(Date.now() + MS_PER_DAY) }),
      ).resolves.toMatchObject({ status: "held" });
    },
  );

  it("sets money aside once for a request sent twice", async () => {
    const { organizationId } = await payingTeam();
    const id = randomUUID();
    const first = await hold({ id, organizationId, what: "call" });

    await expect(hold({ id, organizationId, what: "call" })).resolves.toStrictEqual(first);
    await expect(readMonth(organizationId)).resolves.toMatchObject({ reservedMicros: 900_000n });
  });
});

describe(hasLivePlan, () => {
  it("keeps a failed card's plan until it closes, and nothing new starts after it", async () => {
    const { organizationId, subscription } = await payingTeam();

    await db
      .update(tables.subscriptions)
      .set({ status: "past_due" })
      .where(eq(tables.subscriptions.id, subscription.id));

    const closesIn = (days: number) =>
      db
        .update(tables.brandPeriods)
        .set({ pausedAt: new Date(Date.now() + days * MS_PER_DAY) })
        .where(eq(tables.brandPeriods.organizationId, organizationId));

    await closesIn(1);

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await closesIn(-1);

    await expect(hasLivePlan(organizationId)).resolves.toBe(false);

    await expect(hold({ organizationId, what: "chat" })).resolves.toStrictEqual({
      status: "unpaid",
    });
  });

  it("keeps a contract past its last day, until our team ends it", async () => {
    const { organizationId } = await makeCompany();
    const over = new Date(Date.now() - MS_PER_DAY);

    const plan = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({
          periodEnd: over,
          periodStart: new Date(Date.now() - 100 * MS_PER_DAY),
          plan: "teams",
          provider: "zoonk",
          referenceId: organizationId,
          status: "active",
        })
        .returning(),
    );

    await expect(hasLivePlan(organizationId)).resolves.toBe(true);

    await db
      .update(tables.subscriptions)
      .set({ canceledAt: over })
      .where(eq(tables.subscriptions.id, plan.id));

    await expect(hasLivePlan(organizationId)).resolves.toBe(false);
  });

  it("has none once the company closed", async () => {
    const { db: client, organizationId } = await payingTeam();
    await client.update(tables.teamsCompanies).set({ closedAt: new Date() });

    await expect(hasLivePlan(organizationId)).resolves.toBe(false);
  });
});
