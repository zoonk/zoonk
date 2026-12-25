import { eq, foundRow, matching, tables } from "@zoonk/db";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { get } from "../_test-utils/ask-teams";
import { deleteAccount } from "../_test-utils/delete-account";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { addPeopleFromList, readPeopleFrom, undoPeopleFromList } from "../joining/import-people";
import { changeLastDay, seePlace } from "../leaving/change-last-day";
import { closeLastDays } from "../today/company-day";
import { seeToday } from "../today/see-today";
import { changeRole } from "./change-role";
import { letWaitingIn } from "./let-waiting-in";
import { bringBackPerson, takeOutPerson } from "./take-out";

const LAST_DAY = "2027-04-15";

const goTo = (day: string) =>
  vi.useFakeTimers({ now: new Date(`2027-${day}T14:00:00Z`), toFake: ["Date"] });

const setLastDay = (world: TeamsWorld, personId: string) =>
  get(world, { capability: changeLastDay, sent: { day: LAST_DAY, personId } });

const readPlace = (world: TeamsWorld, personId: string) =>
  get(world, { capability: seePlace, sent: { personId } });

async function hire({ db: client }: TeamsWorld): Promise<string> {
  const { id } = foundRow(
    await client
      .insert(tables.teamsPeople)
      .values({ approvedAt: new Date(), firstDay: new Date("2027-04-10"), name: "Kim Hale" })
      .returning(),
  );

  return id;
}

/** Brings a list as a manager would, and says yes to all of it. */
async function bring(
  world: TeamsWorld,
  { left = [], text }: { left?: string[]; text: string },
): Promise<string> {
  const company = world.address;

  return world.as("maya", async () => {
    const read = await readPeopleFrom({
      company,
      list: {
        bytes: new TextEncoder().encode(text),
        contentType: "text/csv",
        fileName: "people.csv",
      },
    });

    const listId = read.status === "ready" ? read.data.id : "";

    await expect(addPeopleFromList({ answers: {}, company, left, listId })).resolves.toMatchObject({
      status: "ready",
    });

    return listId;
  });
}

const listNoah = (firstDay: string) =>
  `Name,Employee number,First day\nNoah Fischer,777,${firstDay}`;

const undo = (world: TeamsWorld, listId: string) =>
  world.as("maya", () => undoPeopleFromList({ company: world.address, listId }));

describe("what somebody set ahead", () => {
  let world: TeamsWorld;

  beforeEach(async () => {
    goTo("04-04");
    world = await makeTeamsWorld();
    await contractFixture({ organizationId: world.organizationId });
  });

  it("stays as they start: hired for six days, they're out after six", async () => {
    const personId = await hire(world);
    await setLastDay(world, personId);

    goTo("04-10");
    await letWaitingIn(world.organizationId);

    await expect(readPlace(world, personId)).resolves.toMatchObject({ lastDay: LAST_DAY });

    goTo("04-16");
    await closeLastDays({ now: new Date(), organizationId: world.organizationId });

    await expect(
      world.db.query.teamsStays.findMany({ where: { personId } }),
    ).resolves.toMatchObject([{ fromDay: new Date("2027-04-10"), toDay: new Date(LAST_DAY) }]);
  });

  it("stays when they were taken out by mistake and come back on another day", async () => {
    const { id: personId } = world.people.noah;
    await setLastDay(world, personId);
    await get(world, { capability: takeOutPerson, sent: { personId } });

    goTo("04-07");
    await get(world, { capability: bringBackPerson, sent: { personId } });

    await expect(readPlace(world, personId)).resolves.toMatchObject({ lastDay: LAST_DAY });
  });

  it("stays when a list that took them out is undone, with what they were there", async () => {
    const { noah, writer } = world.people;
    await setLastDay(world, noah.id);
    await setLastDay(world, writer.id);

    await world.db
      .update(tables.teamsPeople)
      .set({ importId: await bring(world, { text: "Name,Employee number\nKim Hale,612" }) })
      .where(matching.teamsPeople({ id: { in: [noah.id, writer.id] } }));

    const listId = await bring(world, {
      left: [noah.id, writer.id],
      text: "Name,Employee number\nKim Hale,612",
    });

    goTo("04-07");
    await undo(world, listId);

    await expect(
      world.db.query.teamsPeople.findMany({
        columns: { leavesOn: true, leftOn: true, role: true },
        orderBy: { name: "asc" },
        where: { id: { in: [noah.id, writer.id] } },
      }),
    ).resolves.toStrictEqual([
      { leavesOn: new Date(LAST_DAY), leftOn: null, role: "writes" },
      { leavesOn: new Date(LAST_DAY), leftOn: null, role: "learns" },
    ]);
  });

  it("isn't undone with an older list when a newer one changed it", async () => {
    const { id } = world.people.noah;

    await world.db
      .update(tables.teamsPeople)
      .set({ number: "777" })
      .where(eq(tables.teamsPeople.id, id));

    const first = await bring(world, { text: listNoah("2027-05-03") });
    await bring(world, { text: listNoah("2027-05-17") });
    await undo(world, first);

    await expect(world.db.query.teamsPeople.findFirst({ where: { id } })).resolves.toMatchObject({
      firstDay: new Date("2027-05-17"),
    });
  });

  it("goes when the company becomes theirs, and they hear which day it was", async () => {
    const { maya, victor } = world.people;

    await get(world, {
      as: "victor",
      capability: changeLastDay,
      sent: { day: LAST_DAY, personId: maya.id },
    });

    await deleteAccount(victor.userId);

    await expect(get(world, { capability: seeToday })).resolves.toMatchObject({
      leavesOn: null,
      nowOwns: { wasLeavingOn: new Date(LAST_DAY) },
    });

    await expect(
      get(world, { capability: changeRole, sent: { personId: maya.id, role: "learns" } }),
    ).rejects.toThrow("lastOwner");
  });
});
