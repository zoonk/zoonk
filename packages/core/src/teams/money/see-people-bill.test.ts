import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { MICROS_PER_CENT } from "../../brands/billing/_utils/bill-amounts";
import { get } from "../_test-utils/ask-teams";
import { startPaying } from "../_test-utils/paying-team";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { seeBill } from "./see-bill";
import { seePeopleBill } from "./see-people-bill";

async function payingWorld() {
  const world = await makeTeamsWorld({ isPaid: false });
  await startPaying(world);
  return world;
}

const readBill = (world: TeamsWorld) => get(world, { as: "victor", capability: seeBill, sent: {} });

async function readPeople(world: TeamsWorld, firstDay: Date) {
  const sent = { firstDay: toIsoDay(firstDay) };
  const seen = await get(world, { as: "victor", capability: seePeopleBill, sent });
  return { ...seen, sum: seen.people.reduce((sum, { cents }) => sum + cents, 0) };
}

async function stay(world: TeamsWorld, personId: string, days: { from?: Date; to?: Date }) {
  await world.db
    .update(tables.teamsStays)
    .set({ fromDay: days.from, toDay: days.to })
    .where(matching.teamsStays({ personId }));

  if (days.to) {
    await world.db
      .update(tables.teamsPeople)
      .set({ leftOn: days.to })
      .where(eq(tables.teamsPeople.id, personId));
  }
}

describe("who a bill is for", () => {
  it("adds up to the cent to the people's line, with whoever came or left in the middle of it", async () => {
    const world = await payingWorld();
    const { marcus, nina } = world.people;
    const { month } = await readBill(world);
    const { firstDay, people } = foundRow(month);

    await stay(world, nina.id, { to: addDays(firstDay, 4) });
    await stay(world, marcus.id, { from: addDays(firstDay, 6) });

    const after = foundRow((await readBill(world)).month);
    const seen = await readPeople(world, firstDay);
    const of = (id: string) => seen.people.find((person) => person.id === id);

    expect(after.people.cents).toBeLessThan(people.cents);
    expect(seen).toMatchObject({ cents: after.people.cents, otherCents: 0, personCents: 500 });
    expect(seen.sum).toBe(after.people.cents);

    expect(of(nina.id)).toMatchObject({
      days: 5,
      firstDay,
      isWhole: false,
      lastDay: addDays(firstDay, 4),
    });

    expect(of(marcus.id)).toMatchObject({ firstDay: addDays(firstDay, 6), isWhole: false });
    expect(of(world.people.maya.id)).toMatchObject({ cents: 500, isWhole: true });
  });

  it("keeps the amount of a bill that closed, and says what these people don't come to", async () => {
    const world = await payingWorld();
    const { firstDay } = foundRow((await readBill(world)).month);
    const { organizationId } = world;

    const period = foundRow(await db.query.brandPeriods.findFirst({ where: { organizationId } }));

    const charged = (await readPeople(world, firstDay)).cents + 125;

    await db
      .insert(tables.brandCharges)
      .values({
        amountMicros: BigInt(charged) * BigInt(MICROS_PER_CENT),
        kind: "people",
        occurredAt: new Date(),
        organizationId,
        periodId: period.id,
        sourceKey: period.id,
      });

    await db
      .update(tables.brandPeriods)
      .set({ closedAt: new Date() })
      .where(eq(tables.brandPeriods.id, period.id));

    const seen = await readPeople(world, firstDay);

    expect(seen).toMatchObject({ cents: charged, otherCents: 125 });
    expect(seen.sum + seen.otherCents).toBe(charged);
  });
});
