import { eq, foundRow, tables } from "@zoonk/db";
import { addDays, addMonths, toIsoDay } from "@zoonk/utils/calendar-day";
import { describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeCompanySettings } from "../company/change-company";
import { changeTheirDay } from "../giving/change-day";
import { takeMessage } from "../messages/send-messages";
import { seePerson } from "../results/see-person";
import { oweReminders, renew } from "../today/company-day";
import { getCompanyDay } from "./_utils/today";
import { addLaw, changeLawSchedule } from "./add-law";
import { readRequired } from "./read-required";
import { recordTaught } from "./record-taught";

const SHOPS = "us-shop-violence-new-york";
const ALCOHOL = "us-alcohol";
const ZONE = { timeZone: "America/New_York" };
const TODAY = getCompanyDay(ZONE, new Date());

/** Another round is open a month before its day, so this one is open by the yearly schedule alone. */
const NEXT_YEARLY = addDays(TODAY, 7);
const TAUGHT = addMonths(NEXT_YEARLY, -12);

async function setUp(cardId: string, sent: { place?: string; schedule?: string | null } = {}) {
  const world = await makeTeamsWorld();
  const { id: trainingId } = await get(world, { capability: addLaw, sent: { cardId, ...sent } });

  await world.db
    .update(tables.teamsTrainings)
    .set({ state: "ready" })
    .where(eq(tables.teamsTrainings.id, trainingId));

  const personId = world.people.carla.id;

  return {
    personId,
    pick: (schedule: string | null) =>
      get(world, { capability: changeLawSchedule, sent: { schedule, trainingId } }),
    readOpen: () =>
      world.db.query.teamsWorks.findMany({
        columns: { dueOn: true, id: true, startedOn: true },
        where: { doneOn: { isNull: true }, personId, trainingId },
      }),
    readProof: () =>
      world.db.query.teamsProofs.findFirst({ where: { personId, trainingId } }).then(foundRow),
    /** And the next morning, which opens another round. */
    teach: async (day = TAUGHT) => {
      await get(world, {
        capability: recordTaught,
        sent: {
          at: "Albany",
          by: "Sam Okafor",
          day: toIsoDay(day),
          personIds: [personId],
          trainingId,
        },
      });

      await renew({ now: new Date(), organizationId: world.organizationId, personIds: [personId] });
    },
    trainingId,
    world,
  };
}

const readDue = async (world: TeamsWorld, personId: string) => {
  const { works } = await get(world, { capability: seePerson, sent: { personId } });
  return works.filter(({ doneOn, isRequired }) => isRequired && !doneOn).map(({ dueOn }) => dueOn);
};

describe("the dates of a law whose schedule was corrected", () => {
  it.each([{ to: "small" }, { to: null }])(
    "leave with the reminder that waits for them: $to",
    async ({ to }) => {
      const { personId, pick, readOpen, readProof, teach, world } = await setUp(SHOPS);
      await teach();
      await pick("large");

      await expect(readDue(world, personId)).resolves.toStrictEqual([NEXT_YEARLY]);

      const { organizationId } = world;
      const inTwoDays = new Date(addDays(NEXT_YEARLY, -2).getTime() + 15 * 60 * 60 * 1000);
      const proof = await readProof();
      await oweReminders({ now: inTwoDays, organizationId });

      const reminder = foundRow(
        await world.db.query.teamsMessages.findFirst({ where: { kind: "dueSoon", personId } }),
      );

      await pick(to);

      await expect(readOpen()).resolves.toStrictEqual([]);
      await expect(readDue(world, personId)).resolves.toStrictEqual([]);
      await expect(takeMessage({ id: reminder.id, now: inTwoDays })).resolves.toBeNull();
      // What's done stays as it was written.
      await expect(readProof()).resolves.toStrictEqual(proof);
    },
  );

  it("leave too when the record itself was dated by the schedule that wasn't theirs", async () => {
    const { personId, pick, readOpen, readProof, teach, trainingId, world } = await setUp(SHOPS, {
      schedule: "large",
    });

    await teach();

    await expect(readOpen()).resolves.toMatchObject([{ dueOn: NEXT_YEARLY }]);
    await expect(readProof()).resolves.toMatchObject({ validUntil: NEXT_YEARLY });

    const read = async () => {
      const { all, done } = await get(world, { capability: readRequired, sent: { trainingId } });
      return { all, done, due: await readDue(world, personId) };
    };

    await pick("small");

    await expect(read()).resolves.toStrictEqual({ all: 1, done: 1, due: [] });

    await pick(null);

    await expect(read()).resolves.toStrictEqual({ all: 1, done: 1, due: [] });

    await pick("large");

    await expect(readOpen()).resolves.toMatchObject([{ dueOn: NEXT_YEARLY }]);
    await expect(readProof()).resolves.toMatchObject({ validUntil: NEXT_YEARLY });
  });

  it("still count somebody by the longer schedule once the shorter one's day passed", async () => {
    const { pick, teach, trainingId, world } = await setUp(SHOPS, { schedule: "large" });
    await teach(addMonths(TODAY, -18));

    const read = async () => {
      const { all, done } = await get(world, { capability: readRequired, sent: { trainingId } });
      return { all, done };
    };

    await expect(read()).resolves.toStrictEqual({ all: 1, done: 0 });

    await pick("small");

    await expect(read()).resolves.toStrictEqual({ all: 1, done: 1 });
  });

  it("stay where somebody at the company picked the day", async () => {
    const { pick, readOpen, teach, world } = await setUp(SHOPS, { schedule: "large" });
    await teach();
    const [work] = await readOpen();
    const day = addDays(TODAY, 20);

    await get(world, {
      capability: changeTheirDay,
      sent: { day: toIsoDay(day), workId: work?.id },
    });

    await pick("small");
    await pick(null);

    await expect(readOpen()).resolves.toMatchObject([{ dueOn: day, id: work?.id }]);
  });

  it("stay where somebody began", async () => {
    const { personId, pick, readOpen, teach, world } = await setUp(SHOPS, { schedule: "large" });
    await teach();

    await world.db
      .update(tables.teamsWorks)
      .set({ startedOn: TODAY })
      .where(eq(tables.teamsWorks.personId, personId));

    await pick(null);

    await expect(readOpen()).resolves.toMatchObject([{ dueOn: NEXT_YEARLY, startedOn: TODAY }]);
  });
});

describe("the dates of a law in a company that corrects its state", () => {
  it.each([[], ["NY"], [null], ["NY", "CA", "TX"]])(
    "are the ones the law has there, whatever was saved in between: %s",
    async (...between) => {
      const world = await makeTeamsWorld();
      const { organizationId } = world;
      await world.db.update(tables.teamsCompanies).set({ region: "CA" });

      const { id: trainingId } = await get(world, {
        capability: addLaw,
        sent: { cardId: ALCOHOL },
      });

      const personId = world.people.carla.id;
      const nextInCalifornia = addDays(TODAY, 7);

      await get(world, {
        capability: recordTaught,
        sent: {
          at: "Fresno",
          by: "Sam Okafor",
          day: toIsoDay(addMonths(nextInCalifornia, -36)),
          personIds: [personId],
          trainingId,
        },
      });

      await world.db
        .update(tables.teamsTrainings)
        .set({ state: "ready" })
        .where(eq(tables.teamsTrainings.id, trainingId));

      const wake = () => renew({ now: new Date(), organizationId, personIds: [personId] });

      const move = async (region: string | null) => {
        await get(world, { capability: changeCompanySettings, sent: { region } });
        await wake();
      };

      const read = () =>
        world.db.query.teamsAssignments.findFirst({
          columns: { everyMonths: true },
          where: { trainingId },
          with: { works: { columns: { dueOn: true }, where: { doneOn: { isNull: true } } } },
        });

      await wake();
      const inCalifornia = { everyMonths: 36, works: [{ dueOn: nextInCalifornia }] };

      await expect(read()).resolves.toStrictEqual(inCalifornia);

      const now = new Date(addDays(nextInCalifornia, -2).getTime() + 15 * 60 * 60 * 1000);
      await oweReminders({ now, organizationId });

      const reminder = foundRow(
        await world.db.query.teamsMessages.findFirst({ where: { kind: "dueSoon", personId } }),
      );

      for (const region of between) {
        // oxlint-disable-next-line no-await-in-loop -- One answer after another, as somebody gives them.
        await move(region);
      }

      await move("WA");

      await expect(read()).resolves.toStrictEqual({ everyMonths: 60, works: [] });
      await expect(readDue(world, personId)).resolves.toStrictEqual([]);
      await expect(takeMessage({ id: reminder.id, now })).resolves.toBeNull();

      await move("CA");

      await expect(read()).resolves.toStrictEqual(inCalifornia);
    },
  );

  it("go where no law there says one", async () => {
    const { personId, readOpen, teach, world } = await setUp(SHOPS, { schedule: "large" });
    await teach();

    await expect(readOpen()).resolves.toHaveLength(1);

    await get(world, { capability: changeCompanySettings, sent: { region: "OH" } });

    await expect(readOpen()).resolves.toStrictEqual([]);

    const { organizationId } = world;
    await renew({ now: new Date(), organizationId, personIds: [personId] });

    await expect(readOpen()).resolves.toStrictEqual([]);
  });
});
