import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { savePaidCall } from "../../ai-calls/save-call";
import { type AiCallRow } from "../../ai-calls/write-ai-calls";
import { MICROS_PER_DOLLAR } from "../../brands/billing/_utils/bill-amounts";
import { chargeHold, settleHold } from "../../brands/billing/charges";
import { anEmail } from "../_test-utils/an-email";
import { payingTeam, readMonth } from "../_test-utils/paying-team";
import { type makeCompany } from "../_test-utils/teams-world";
import { endAiCeiling } from "./_utils/ai-ceiling";
import { toOpenedMark } from "./_utils/opened-by";
import { readShownCeiling } from "./_utils/read-ceiling";
import { holdForCompany } from "./hold-for-company";
import { oweTeamsBillNotices } from "./owe-bill-notices";
import { readTeamsBillFacts, readTeamsCeilingFacts } from "./read-bill-facts";

type Company = Pick<Awaited<ReturnType<typeof makeCompany>>, "db" | "organizationId">;

async function addPeople(
  { db: client }: Company,
  { cameIn = true, count, role }: { cameIn?: boolean; count: number; role?: "owns" | "runs" },
): Promise<string[]> {
  const people = await Promise.all(
    Array.from({ length: count }, async () => {
      const user = cameIn ? await userFixture() : null;

      const { id } = foundRow(
        await client
          .insert(tables.teamsPeople)
          .values({ approvedAt: new Date(), email: anEmail(), name: "Ana", role, userId: user?.id })
          .returning(),
      );

      await client
        .insert(tables.teamsStays)
        .values({ fromDay: new Date("2026-01-05"), personId: id });

      return id;
    }),
  );

  return people;
}

function chat(organizationId: string, more: { mustStart?: boolean; started?: boolean } = {}) {
  return db.transaction((tx) =>
    holdForCompany(tx, { ...more, id: randomUUID(), organizationId, what: "chat" }),
  );
}

const toCall = (call: Pick<AiCallRow, "costUsd" | "failed" | "payerOrganizationId">) => ({
  contentScope: "private" as const,
  latencyMs: 10,
  model: "openai/gpt-6-sol",
  promptVersion: "1",
  provider: "openai",
  requestedModel: "openai/gpt-6-sol",
  runId: randomUUID(),
  task: "lesson-writer",
  ...call,
});

async function spend(organizationId: string, dollars: number): Promise<void> {
  const held = await chat(organizationId, { started: true });

  if (held.status !== "held") {
    throw new Error(`Refused: ${held.status}`);
  }

  await db.transaction((tx) =>
    chargeHold(tx, {
      holdId: held.holdId,
      kind: "ai",
      micros: dollars * MICROS_PER_DOLLAR,
      occurredAt: new Date(),
      sourceKey: randomUUID(),
    }),
  );
}

describe("a company whose card never paid", () => {
  it("stops at $50 and $2 for each person who came in, and starts what has a date", async () => {
    const company = await payingTeam();
    const { organizationId } = company;
    await addPeople(company, { count: 3 });
    await addPeople(company, { cameIn: false, count: 20 });
    await spend(organizationId, 55.85);

    await expect(chat(organizationId)).resolves.toMatchObject({ status: "held" });
    await expect(chat(organizationId)).resolves.toStrictEqual({ status: "paused" });

    await expect(chat(organizationId, { mustStart: true })).resolves.toMatchObject({
      status: "held",
    });

    await expect(chat(organizationId, { started: true })).resolves.toMatchObject({
      status: "held",
    });

    await addPeople(company, { count: 1 });

    await expect(chat(organizationId)).resolves.toMatchObject({ status: "held" });
  });

  it("starts nothing past twice that, not even what has a date or was begun, however many ask at once", async () => {
    const { organizationId } = await payingTeam();
    await spend(organizationId, 90);

    // Calls that failed are on no bill, and still cost us.
    await db
      .insert(tables.aiCalls)
      .values(toCall({ costUsd: 9.75, failed: true, payerOrganizationId: organizationId }));

    const asked = await Promise.all([
      chat(organizationId, { mustStart: true }),
      chat(organizationId, { started: true }),
      chat(organizationId, { mustStart: true }),
    ]);

    expect(asked.map(({ status }) => status).toSorted()).toStrictEqual(["held", "held", "paused"]);
  });

  it("counts an answer that no bill has, once, whatever became of its lesson", async () => {
    const { organizationId } = await payingTeam();

    const answer = async (dollars: number, isMade: boolean) => {
      const held = await db.transaction((tx) =>
        holdForCompany(tx, { id: randomUUID(), organizationId, started: true, what: "newLesson" }),
      );

      if (held.status === "held") {
        const row = toCall({ costUsd: dollars, failed: false });
        await savePaidCall({ holdId: held.holdId, row });
        await settleHold(held.holdId, { isMade });
      }

      return held.status;
    };

    // Of the first $97 a bill has $1.20, which is 60 cents at our cost. The rest and what failed are ours.
    await expect(answer(97, true)).resolves.toBe("held");
    await expect(answer(0.9, false)).resolves.toBe("held");
    await expect(answer(0.8, false)).resolves.toBe("held");
    await expect(answer(0.1, false)).resolves.toBe("paused");

    await expect(readMonth(organizationId)).resolves.toMatchObject({
      reservedMicros: 0n,
      settledMicros: 1_200_000n,
    });
  });

  it("counts what a run that died had cost before it starts anything else", async () => {
    const { organizationId } = await payingTeam();

    const held = await db.transaction((tx) =>
      holdForCompany(tx, { id: randomUUID(), organizationId, started: true, what: "newLesson" }),
    );

    const { holdId } = held.status === "held" ? held : { holdId: "" };
    await savePaidCall({ holdId, row: toCall({ costUsd: 101, failed: false }) });

    await db
      .update(tables.brandHolds)
      .set({ createdAt: new Date(Date.now() - 2 * MS_PER_DAY) })
      .where(eq(tables.brandHolds.id, holdId));

    await expect(chat(organizationId, { started: true })).resolves.toStrictEqual({
      status: "paused",
    });
  });

  it("grows with who came in, up to $500", async () => {
    const company = await payingTeam();
    const { organizationId } = company;
    await addPeople(company, { count: 230 });

    await expect(readShownCeiling(db, { now: new Date(), organizationId })).resolves.toMatchObject({
      ceilingCents: 50_000,
    });
  });

  it("shares one ceiling among the companies one person opened, a deleted one included, until each pays", async () => {
    const opener = await userFixture();

    const companies = await Promise.all(
      [1, 2, 3].map(async () => {
        const company = await payingTeam();

        const { id } = foundRow(
          await company.db
            .insert(tables.teamsPeople)
            .values({
              approvedAt: new Date(),
              email: anEmail(),
              name: "Ana",
              role: "owns",
              userId: opener.id,
            })
            .returning(),
        );

        await company.db
          .insert(tables.teamsHistories)
          .values({ by: "person", personId: id, what: "openCompany" });

        return company.organizationId;
      }),
    );

    const [first = "", second = "", third = ""] = companies;

    // The same person in all three counts once, so it's $52.
    await spend(first, 30);
    await spend(second, 21.85);

    const lastOnes = await Promise.all([chat(second), chat(third)]);

    expect(lastOnes.map(({ status }) => status).toSorted()).toStrictEqual(["held", "paused"]);

    const shown = await readShownCeiling(db, { now: new Date(), organizationId: first });

    expect(shown).toMatchObject({ ceilingCents: 3005, state: "reached", usedCents: 3000 });

    await db
      .update(tables.organizations)
      .set({ metadata: toOpenedMark(opener.id) })
      .where(eq(tables.organizations.id, first));

    await db.delete(tables.teamsCompanies).where(eq(tables.teamsCompanies.organizationId, first));

    await expect(chat(third)).resolves.toStrictEqual({ status: "paused" });

    await endAiCeiling(db, { now: new Date(), organizationId: second });

    await expect(chat(second)).resolves.toMatchObject({ status: "held" });
    await expect(chat(third)).resolves.toMatchObject({ status: "held" });

    // Handing it over to a second account gives it no ceiling of its own.
    await db
      .update(tables.teamsPeople)
      .set({ role: "learns" })
      .where(matching.teamsPeople({ organizationId: third, userId: opener.id }));

    await spend(third, 25);

    await expect(chat(third)).resolves.toStrictEqual({ status: "paused" });
  });

  it("says its own limit is full first, since that one it can raise", async () => {
    const { organizationId } = await payingTeam({ limit: 40 });
    await spend(organizationId, 60);

    await expect(chat(organizationId)).resolves.toStrictEqual({ status: "full" });
  });

  it("gets no second ceiling in a month that opens with the first bill unpaid", async () => {
    const { organizationId, subscription } = await payingTeam();
    await spend(organizationId, 50);
    const { endsAt } = await readMonth(organizationId);

    await db
      .update(tables.brandPeriods)
      .set({ closedAt: endsAt })
      .where(eq(tables.brandPeriods.organizationId, organizationId));

    await db
      .insert(tables.brandPeriods)
      .values({
        endsAt: new Date(endsAt.getTime() + 30 * MS_PER_DAY),
        organizationId,
        startsAt: endsAt,
        subscriptionId: subscription.id,
      });

    await db
      .update(tables.subscriptions)
      .set({ periodEnd: new Date(endsAt.getTime() + 30 * MS_PER_DAY), periodStart: endsAt })
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(chat(organizationId)).resolves.toStrictEqual({ status: "paused" });

    await expect(
      readShownCeiling(db, { now: new Date(endsAt.getTime() + 1), organizationId }),
    ).resolves.toMatchObject({ state: "reached", until: null });
  });

  it("counts what was used once on a card's last day, when the next card has a month too", async () => {
    const { organizationId, subscription } = await payingTeam();
    await spend(organizationId, 30);
    const now = new Date();

    const { id: subscriptionId } = foundRow(
      await db
        .insert(tables.subscriptions)
        .values({
          plan: subscription.plan,
          provider: "stripe",
          referenceId: organizationId,
          startedAt: now,
          status: "active",
        })
        .returning(),
    );

    await db
      .insert(tables.brandPeriods)
      .values({
        endsAt: new Date(now.getTime() + 30 * MS_PER_DAY),
        organizationId,
        startsAt: now,
        subscriptionId,
      });

    await db
      .update(tables.subscriptions)
      .set({ endedAt: now, status: "canceled" })
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(readShownCeiling(db, { now, organizationId })).resolves.toMatchObject({
      state: null,
      usedCents: 3000,
    });

    await expect(chat(organizationId)).resolves.toMatchObject({ status: "held" });
  });

  it("tells nobody that a limit is reached once another month began, and does while it's so", async () => {
    const { organizationId, subscription } = await payingTeam({ limit: 40 });
    await spend(organizationId, 40);
    const { endsAt } = await readMonth(organizationId);
    const next = { periodEnd: new Date(endsAt.getTime() + 30 * MS_PER_DAY), periodStart: endsAt };

    const read = (now: Date) =>
      readTeamsBillFacts(db, { now, organizationId, what: "limitReached" });

    await expect(read(new Date())).resolves.toMatchObject({ aiCents: 4000, limitCents: 4000 });

    // Our job closes the one before a moment later.
    await db
      .insert(tables.brandPeriods)
      .values({
        endsAt: next.periodEnd,
        organizationId,
        startsAt: endsAt,
        subscriptionId: subscription.id,
      });

    await db
      .update(tables.subscriptions)
      .set(next)
      .where(eq(tables.subscriptions.id, subscription.id));

    await expect(read(new Date(endsAt.getTime() + 1))).resolves.toBeNull();
  });

  it("has none once it ended", async () => {
    const { organizationId } = await payingTeam();
    await spend(organizationId, 500);
    await endAiCeiling(db, { now: new Date(), organizationId });

    await expect(chat(organizationId)).resolves.toMatchObject({ status: "held" });
    await expect(readShownCeiling(db, { now: new Date(), organizationId })).resolves.toBeNull();
  });

  it("tells whoever owns or runs it at 80% and at the end, in its own money", async () => {
    const company = await payingTeam({ country: "BR" });
    const { db: client, organizationId } = company;

    const [owner, runner] = [
      await addPeople(company, { count: 1, role: "owns" }),
      await addPeople(company, { count: 1, role: "runs" }),
    ];

    await addPeople(company, { count: 1 });
    const now = new Date();

    const told = async () => {
      await oweTeamsBillNotices(organizationId);

      const messages = await client.query.teamsMessages.findMany({ where: { kind: "ceiling" } });

      return (kind: string) => messages.filter(({ about }) => about === kind);
    };

    // $56 for three people: 80% is $44.80.
    await spend(organizationId, 44);

    const early = await told();

    expect(early("ceilingNear")).toStrictEqual([]);

    await spend(organizationId, 1);
    const near = await told();

    expect(
      near("ceilingNear")
        .map(({ personId }) => personId)
        .toSorted(),
    ).toStrictEqual([...owner, ...runner].toSorted());

    // Five reais for a dollar.
    await expect(
      readTeamsCeilingFacts(db, { now, organizationId, what: "ceilingNear" }),
    ).resolves.toMatchObject({ ceilingCents: 28_000, currency: "brl", usedCents: 22_500 });

    await spend(organizationId, 11);

    const reached = await told();

    expect(reached("ceilingReached")).toHaveLength(2);

    await expect(
      readTeamsCeilingFacts(db, { now, organizationId, what: "ceilingNear" }),
    ).resolves.toBeNull();

    await expect(
      client.query.teamsMessages.findMany({ where: { kind: "bill" } }),
    ).resolves.toMatchObject([{ about: "usageJump", personId: owner[0] }]);

    await expect(
      readTeamsBillFacts(db, { now, organizationId, what: "usageJump" }),
    ).resolves.toMatchObject({ what: "usageJump" });
  });
});
