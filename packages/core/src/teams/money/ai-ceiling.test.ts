import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { MICROS_PER_DOLLAR } from "../../brands/billing/_utils/bill-amounts";
import { chargeHold } from "../../brands/billing/charges";
import { payingTeam, readMonth } from "../_test-utils/paying-team";
import { type makeCompany } from "../_test-utils/teams-world";
import { endAiCeiling } from "./_utils/ai-ceiling";
import { toOpenedMark } from "./_utils/opened-by";
import { readShownCeiling } from "./_utils/read-ceiling";
import { holdForCompany } from "./hold-for-company";
import { oweTeamsBillNotices } from "./owe-bill-notices";
import { readTeamsBillFacts, readTeamsCeilingFacts } from "./read-bill-facts";

type Company = Pick<Awaited<ReturnType<typeof makeCompany>>, "db" | "organizationId">;

/** Signed in and approved, unless they're only a name on the list. */
async function addPeople(
  { db }: Company,
  { cameIn = true, count, role }: { cameIn?: boolean; count: number; role?: "owns" | "runs" },
): Promise<string[]> {
  const people = await Promise.all(
    Array.from({ length: count }, async () => {
      const user = cameIn ? await userFixture() : null;

      const { id } = await db.teamsPerson.create({
        data: { approvedAt: new Date(), name: "Ana", role, userId: user?.id },
      });

      await db.teamsStay.create({ data: { fromDay: new Date("2026-01-05"), personId: id } });
      return id;
    }),
  );

  return people;
}

function chat(organizationId: string, more: { mustStart?: boolean; started?: boolean } = {}) {
  return prisma.$transaction((tx) =>
    holdForCompany(tx, { ...more, id: randomUUID(), organizationId, what: "chat" }),
  );
}

async function spend(organizationId: string, dollars: number): Promise<void> {
  const held = await chat(organizationId, { started: true });

  if (held.status !== "held") {
    throw new Error(`Refused: ${held.status}`);
  }

  await prisma.$transaction((tx) =>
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

    // One more person comes in, and there's room again.
    await addPeople(company, { count: 1 });

    await expect(chat(organizationId)).resolves.toMatchObject({ status: "held" });
  });

  it("shares one ceiling among the companies one person opened, a deleted one included, until each pays", async () => {
    const opener = await userFixture();

    const companies = await Promise.all(
      [1, 2, 3].map(async () => {
        const company = await payingTeam();

        const { id } = await company.db.teamsPerson.create({
          data: { approvedAt: new Date(), name: "Ana", role: "owns", userId: opener.id },
        });

        await company.db.teamsHistory.create({
          data: { by: "person", personId: id, what: "openCompany" },
        });

        return company.organizationId;
      }),
    );

    const [first = "", second = "", third = ""] = companies;

    // The same person in all three counts once, so it's $52.
    await spend(first, 30);
    await spend(second, 21.85);

    const lastOnes = await Promise.all([chat(second), chat(third)]);

    expect(lastOnes.map(({ status }) => status).toSorted()).toStrictEqual(["held", "paused"]);

    // Whoever runs one sees what it used alone, of what's left for it.
    const shown = await readShownCeiling(prisma, { now: new Date(), organizationId: first });

    expect(shown).toMatchObject({ ceilingCents: 3005, state: "reached", usedCents: 3000 });

    await prisma.organization.update({
      data: { metadata: toOpenedMark(opener.id) },
      where: { id: first },
    });

    await prisma.teamsCompany.delete({ where: { organizationId: first } });

    await expect(chat(third)).resolves.toStrictEqual({ status: "paused" });

    await endAiCeiling(prisma, { now: new Date(), organizationId: second });

    await expect(chat(second)).resolves.toMatchObject({ status: "held" });
    // What the one that paid used isn't owed anymore.
    await expect(chat(third)).resolves.toMatchObject({ status: "held" });

    // Handed over to somebody else, it isn't paused by what the first owner does in others.
    await spend(third, 25);

    await expect(chat(third)).resolves.toStrictEqual({ status: "paused" });

    await prisma.teamsPerson.updateMany({
      data: { role: "learns" },
      where: { organizationId: third, userId: opener.id },
    });

    await expect(chat(third)).resolves.toMatchObject({ status: "held" });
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

    await prisma.brandPeriod.updateMany({ data: { closedAt: endsAt }, where: { organizationId } });

    await prisma.brandPeriod.create({
      data: {
        endsAt: new Date(endsAt.getTime() + 30 * MS_PER_DAY),
        organizationId,
        startsAt: endsAt,
        subscriptionId: subscription.id,
      },
    });

    await prisma.subscription.update({
      data: { periodEnd: new Date(endsAt.getTime() + 30 * MS_PER_DAY), periodStart: endsAt },
      where: { id: subscription.id },
    });

    await expect(chat(organizationId)).resolves.toStrictEqual({ status: "paused" });

    await expect(
      readShownCeiling(prisma, { now: new Date(endsAt.getTime() + 1), organizationId }),
    ).resolves.toMatchObject({ state: "reached", until: null });
  });

  it("has none once it ended", async () => {
    const { organizationId } = await payingTeam();
    await spend(organizationId, 500);
    await endAiCeiling(prisma, { now: new Date(), organizationId });

    await expect(chat(organizationId)).resolves.toMatchObject({ status: "held" });
    await expect(readShownCeiling(prisma, { now: new Date(), organizationId })).resolves.toBeNull();
  });

  it("tells whoever owns or runs it at 80% and at the end, in its own money", async () => {
    const company = await payingTeam({ country: "BR" });
    const { db, organizationId } = company;

    const [owner, runner] = [
      await addPeople(company, { count: 1, role: "owns" }),
      await addPeople(company, { count: 1, role: "runs" }),
    ];

    await addPeople(company, { count: 1 });
    const now = new Date();

    const told = async () => {
      await oweTeamsBillNotices(organizationId);

      const messages = await db.teamsMessage.findMany({ where: { kind: "ceiling" } });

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
      readTeamsCeilingFacts({ now, organizationId, what: "ceilingNear" }),
    ).resolves.toMatchObject({ ceilingCents: 28_000, currency: "brl", usedCents: 22_500 });

    await spend(organizationId, 11);

    const reached = await told();

    expect(reached("ceilingReached")).toHaveLength(2);

    await expect(
      readTeamsCeilingFacts({ now, organizationId, what: "ceilingNear" }),
    ).resolves.toBeNull();

    // A first month comes after nothing, so its owner hears it's a lot too.
    await expect(db.teamsMessage.findMany({ where: { kind: "bill" } })).resolves.toMatchObject([
      { about: "usageJump", personId: owner[0] },
    ]);

    await expect(
      readTeamsBillFacts({ now, organizationId, what: "usageJump" }),
    ).resolves.toMatchObject({ what: "usageJump" });
  });
});
