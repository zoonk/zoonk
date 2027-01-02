import { eq, foundRow, matching, tables } from "@zoonk/db";
import { addDays, addMonths, toIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, describe, expect, it } from "vitest";
import { get } from "../_test-utils/ask-teams";
import { writeOurTrainings } from "../_test-utils/our-trainings";
import { letThemKnow, sendMessage } from "../_test-utils/send-message";
import { takeOurs } from "../_test-utils/take-ours";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeCompanySettings } from "../company/change-company";
import { changeTheirDay } from "../giving/change-day";
import { addPastTraining, readPastFrom, readPastTraining } from "../proof/past-training";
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
    take: async (day = TAUGHT) => {
      await takeOurs({ trainingId, world }, { day, personId });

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
  beforeAll(() => writeOurTrainings(SHOPS));

  it.each([{ to: "small" }, { to: null }])(
    "leave with the reminder that waits for them: $to",
    async ({ to }) => {
      const { personId, pick, readOpen, readProof, take, world } = await setUp(SHOPS);
      await take();
      await pick("large");

      await expect(readDue(world, personId)).resolves.toStrictEqual([NEXT_YEARLY]);

      const { organizationId } = world;
      const inTwoDays = new Date(addDays(NEXT_YEARLY, -2).getTime() + 15 * 60 * 60 * 1000);
      const proof = await readProof();
      await letThemKnow(world);
      await oweReminders({ now: inTwoDays, organizationId });

      const reminder = foundRow(
        await world.db.query.teamsMessages.findFirst({ where: { kind: "dueSoon", personId } }),
      );

      await pick(to);

      await expect(readOpen()).resolves.toStrictEqual([]);
      await expect(readDue(world, personId)).resolves.toStrictEqual([]);
      await expect(sendMessage({ id: reminder.id, now: inTwoDays })).resolves.toBeNull();
      // What's done stays as it was written.
      await expect(readProof()).resolves.toStrictEqual(proof);
    },
  );

  it("leave too when the record itself was dated by the schedule that wasn't theirs", async () => {
    const { personId, pick, readOpen, readProof, take, trainingId, world } = await setUp(SHOPS, {
      schedule: "large",
    });

    await take();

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
    const { pick, take, trainingId, world } = await setUp(SHOPS, { schedule: "large" });
    await take(addMonths(TODAY, -18));

    const read = async () => {
      const { all, done } = await get(world, { capability: readRequired, sent: { trainingId } });
      return { all, done };
    };

    await expect(read()).resolves.toStrictEqual({ all: 1, done: 0 });

    await pick("small");

    await expect(read()).resolves.toStrictEqual({ all: 1, done: 1 });
  });

  it("stay where somebody at the company picked the day", async () => {
    const { pick, readOpen, take, world } = await setUp(SHOPS, { schedule: "large" });
    await take();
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
    const { personId, pick, readOpen, take, world } = await setUp(SHOPS, { schedule: "large" });
    await take();

    await world.db
      .update(tables.teamsWorks)
      .set({ startedOn: TODAY })
      .where(eq(tables.teamsWorks.personId, personId));

    await pick(null);

    await expect(readOpen()).resolves.toMatchObject([{ dueOn: NEXT_YEARLY, startedOn: TODAY }]);
  });
});

describe("the dates of a law in a company that corrects its state", () => {
  beforeAll(() => writeOurTrainings(SHOPS));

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
        await world.db.query.teamsMessages.findFirst({ where: { kind: "toTeach" } }),
      );

      for (const region of between) {
        // oxlint-disable-next-line no-await-in-loop -- One answer after another, as somebody gives them.
        await move(region);
      }

      await move("WA");

      await expect(read()).resolves.toStrictEqual({ everyMonths: 60, works: [] });
      await expect(readDue(world, personId)).resolves.toStrictEqual([]);
      await expect(sendMessage({ id: reminder.id, now })).resolves.toBeNull();

      await move("CA");

      await expect(read()).resolves.toStrictEqual(inCalifornia);
    },
  );

  it("go where no law there says one", async () => {
    const { personId, readOpen, take, world } = await setUp(SHOPS, { schedule: "large" });
    await take();

    await expect(readOpen()).resolves.toHaveLength(1);

    await get(world, { capability: changeCompanySettings, sent: { region: "OH" } });

    await expect(readOpen()).resolves.toStrictEqual([]);

    const { organizationId } = world;
    await renew({ now: new Date(), organizationId, personIds: [personId] });

    await expect(readOpen()).resolves.toStrictEqual([]);
  });
});

describe("whether it was somebody's first class of a law", () => {
  const FOOD = "us-food-handlers";

  /** In Washington the first one is good for two years, and each after it for three. */
  async function inWashington() {
    const world = await makeTeamsWorld();
    await world.db.update(tables.teamsCompanies).set({ region: "WA" });
    const { id: trainingId } = await get(world, { capability: addLaw, sent: { cardId: FOOD } });

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const { id: personId } = world.people.nina;

    const bring = async (rows: readonly (readonly [Date, Date | null])[]) => {
      const lines = rows.map(([doneOn, end]) =>
        ["Nina Park", "Food", toIsoDay(doneOn), end ? toIsoDay(end) : ""].join(","),
      );

      const started = await world.as("maya", () =>
        readPastFrom({
          company: world.address,
          list: { fileName: null, text: ["Name,Course,Completed,Expires", ...lines].join("\n") },
        }),
      );

      const listId = started.status === "ready" ? started.data.id : "";
      const { kinds } = await get(world, { capability: readPastTraining, sent: { listId } });
      const places = Object.fromEntries(kinds.map(({ key }) => [key, trainingId]));
      await get(world, { capability: addPastTraining, sent: { listId, places } });
    };

    return {
      bring,
      read: async () => {
        const { organizationId } = world;
        await renew({ now: new Date(), organizationId, personIds: [personId] });

        const { all, done, missing } = await get(world, {
          capability: readRequired,
          sent: { trainingId },
        });

        const proofs = await world.db.query.teamsProofs.findMany({
          columns: { validUntil: true },
          orderBy: { doneOn: "asc" },
          where: { trainingId },
        });

        const open = await world.db.$count(
          tables.teamsWorks,
          matching.teamsWorks({ doneOn: { isNull: true }, personId, trainingId }),
        );

        return { all, done, last: proofs.at(-1)?.validUntil, missing: missing.length, open };
      },
      teach: (day: Date) =>
        get(world, {
          capability: recordTaught,
          sent: {
            at: "Tacoma",
            by: "Sam Okafor",
            day: toIsoDay(day),
            personIds: [personId],
            trainingId,
          },
        }),
    };
  }

  const LONG_AGO = addMonths(TODAY, -54);
  const LAST = addMonths(TODAY, -28);
  const isGood = { all: 1, done: 1, last: addMonths(LAST, 36), missing: 0, open: 0 };

  it.each([{ end: addMonths(TODAY, -30) }, { end: null }])(
    "is one answer for the certificate, the count and what's next, whoever dated the one before: $end",
    async ({ end }) => {
      const { bring, read, teach } = await inWashington();
      await bring([[LONG_AGO, end]]);
      await teach(LAST);

      await expect(read()).resolves.toStrictEqual(isGood);
    },
  );

  it("is one answer for two classes on one list, and for one alone", async () => {
    const [both, alone] = [await inWashington(), await inWashington()];

    await both.bring([
      [LONG_AGO, null],
      [LAST, null],
    ]);

    await expect(both.read()).resolves.toStrictEqual(isGood);

    await alone.teach(LAST);

    const isOver = { all: 1, done: 0, last: addMonths(LAST, 24), missing: 1, open: 1 };

    await expect(alone.read()).resolves.toStrictEqual(isOver);

    // One from before it, told later, makes this one a renewal, whose paper says what it said.
    await alone.bring([[LONG_AGO, null]]);

    await expect(alone.read()).resolves.toMatchObject({ all: 1, done: 1, missing: 0 });
  });
});
