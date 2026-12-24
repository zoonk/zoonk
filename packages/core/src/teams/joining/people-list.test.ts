import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { letWaitingIn } from "../people/let-waiting-in";
import { forgetOldLists } from "./forget-old-lists";
import {
  addPeopleFromList,
  getPeopleList,
  getPeopleLists,
  readPeopleFrom,
  undoPeopleFromList,
} from "./import-people";
import { oweFirstInvitations } from "./let-in";
import { movePeople } from "./move-people";

const FAMILIES = ["Silva", "Okafor", "Nowak", "Kaya", "Rossi", "Tanaka", "Dubois", "Weber"];
const GIVEN = ["Ana", "Bruno", "Clara", "Dario", "Elif", "Femi", "Greta", "Hugo", "Ines", "Jonas"];
const TEAMS = ["Support", "Shops", "Drivers", "Finance", "Sales", "Studio"];
const PEOPLE = 148;
const WITHOUT_EMAIL = 52;
const LAST = "Ruth Adler";
/** Where the last hundred of a long list work, and nobody before them. */
const LATE_TEAM = "Night shift";
const LATE_TEAM_FROM = 1100;

/**
 * A payroll file as they come: a title, a row of groups over the headers, headers in three languages, a total at
 * the end, one person on two lines and two who may be one.
 */
function payroll({ count = PEOPLE, withoutEmail = WITHOUT_EMAIL } = {}): string {
  const people = Array.from({ length: count - 1 }, (_, index) => {
    const given = GIVEN[index % GIVEN.length] ?? "";
    const family = `${FAMILIES[index % FAMILIES.length]}${letters(index)}`;
    const email = index < count - withoutEmail ? `p${index}@finch.example` : "";
    const team = index >= LATE_TEAM_FROM ? LATE_TEAM : TEAMS[index % TEAMS.length];
    return `${1000 + index};${family.toUpperCase()};${given};${email};${team};Leo Martins`;
  });

  return [
    "Finch Home;;;;;",
    "Person;;;Work;;",
    "ID / Matrícula;Last name / Apellido / Sobrenome;First name / Nombre de pila;Email / Correo;Team / Equipo;Manager",
    ...people,
    "1000;SILVAAAA;Ana;p0@finch.example;Finance;Leo Martins",
    ";Cho;Daniel;;Drivers;Elena Petrova",
    ";;;;;",
    `Total;${count};;;;`,
  ].join("\r\n");
}

/** A last name of its own for each, since two alike would be asked about. */
function letters(index: number): string {
  return [index, Math.floor(index / 26), Math.floor(index / 676)]
    .map((part) => String.fromCodePoint(97 + (part % 26)))
    .join("");
}

async function givePlan(world: TeamsWorld) {
  await prisma.subscription.create({
    data: {
      periodStart: new Date("2026-01-01"),
      plan: "teams",
      provider: "zoonk",
      referenceId: world.organizationId,
      status: "active",
    },
  });
}

async function readAs(world: TeamsWorld, text: string) {
  const company = world.address;

  const read = await readPeopleFrom({
    company,
    list: {
      bytes: new TextEncoder().encode(text),
      contentType: "text/csv",
      fileName: "people.csv",
    },
  });

  const listId = read.status === "ready" ? read.data.id : "";
  const plan = await getPeopleList({ company, listId });
  return { listId, plan: plan.status === "ready" ? plan.data : null };
}

/** What a list can touch, to compare before and after. */
async function snapshot(world: TeamsWorld) {
  const [groups, members, people, stays] = await Promise.all([
    world.db.teamsGroup.findMany({ orderBy: { id: "asc" }, select: { id: true, name: true } }),
    world.db.teamsGroupPerson.findMany({
      orderBy: [{ groupId: "asc" }, { personId: "asc" }],
      select: { groupId: true, leads: true, personId: true },
    }),
    world.db.teamsPerson.findMany({
      orderBy: { id: "asc" },
      select: { email: true, id: true, leftOn: true, name: true, number: true, place: true },
    }),
    world.db.teamsStay.findMany({
      orderBy: { id: "asc" },
      select: { id: true, personId: true, toDay: true },
    }),
  ]);

  return { groups, members, people, stays };
}

/** One after another, each in a write of its own. */
async function times(count: number, act: () => Promise<unknown>): Promise<void> {
  if (count > 0) {
    await act();
    await times(count - 1, act);
  }
}

/**
 * Has a lot wait for a team somebody else is making, with its people already written, and its connection cut there.
 * The team is never made.
 */
async function dieMakingTeam(
  world: TeamsWorld,
  { act, name }: { act: () => Promise<unknown>; name: string },
) {
  const making = holdLock({
    beforeCommit: () => Promise.reject(new Error("Never made")),
    lock: (tx) => systemDb(tx, world.organizationId).teamsGroup.create({ data: { name } }),
  });

  const holder = await making.pid;
  const dying = safeAsync(act);
  await waitForBlockedStatement(holder, /teams_groups/u);

  await prisma.$queryRaw`
    SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE ${holder}::int = ANY(pg_blocking_pids(pid))
  `;

  const { error } = await dying;

  expect(error?.message).toMatch(/terminat|closed/iu);

  making.release();

  await expect(making.done).rejects.toThrow("Never made");
}

describe("bringing people from a list", () => {
  it("adds 148 from a messy file, asks only the doubts, and undoing leaves nothing behind", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;

    await world.db.teamsPerson.updateMany({
      data: { name: "Dan Cho" },
      where: { id: world.people.carla.id },
    });

    const before = await snapshot(world);

    await world.as("maya", async () => {
      const { listId, plan } = await readAs(world, payroll());

      expect(plan).toMatchObject({
        changed: [],
        doubts: [
          {
            first: { name: "Dan Cho", team: "Warehouse" },
            second: { name: "Daniel Cho", team: "Drivers" },
          },
        ],
        missing: [],
      });

      expect(plan?.added).toHaveLength(148);
      expect(plan?.added.filter(({ email }) => email === null)).toHaveLength(52);

      expect(plan?.added[0]).toMatchObject({ email: "p0@finch.example", team: TEAMS[0] });

      const pressed = await Promise.all(
        [1, 2].map(() => addPeopleFromList({ answers: {}, company, left: [], listId })),
      );

      expect(pressed.filter(({ status }) => status === "ready")).toHaveLength(1);

      const added = await world.db.teamsPerson.findMany({
        include: { groups: true, stays: true },
        where: { importId: listId },
      });

      expect(added).toHaveLength(148);
      expect(added.every(({ stays }) => stays.length === 1 && stays[0]?.toDay === null)).toBe(true);
      expect(added.find(({ number }) => number === "1000")?.groups).toHaveLength(2);

      const invited = await oweFirstInvitations(new Date());

      expect(invited).toBeGreaterThanOrEqual(96);

      await expect(
        world.db.teamsMessage.count({ where: { kind: "invite", person: { importId: listId } } }),
      ).resolves.toBe(96);

      await expect(getPeopleLists({ company })).resolves.toMatchObject({
        data: [{ added: 0 }, { added: 148, id: listId }].toSorted((a, b) => b.added - a.added),
      });

      await expect(undoPeopleFromList({ company, listId })).resolves.toStrictEqual({
        data: { removed: 148 },
        status: "ready",
      });
    });

    await expect(snapshot(world)).resolves.toStrictEqual(before);
  }, 90_000);

  it("shows the second time only who's new, who moved and who's gone, and takes out only who's said", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;

    await world.as("maya", async () => {
      const first = await readAs(
        world,
        "Name,Email,Team\nAda Bell,ada@finch.example,Shops\nBo Lin,bo@finch.example,Shops\nCy Roe,cy@finch.example,Shops",
      );

      await addPeopleFromList({ answers: {}, company, left: [], listId: first.listId });
      const before = await snapshot(world);

      const second = await readAs(
        world,
        "Name,Email,Team\nAda Bell,ada@finch.example,Sales\nDee Fox,dee@finch.example,Shops\nCy Roe,cy@finch.example,Shops",
      );

      expect(second.plan).toMatchObject({
        added: [{ email: "dee@finch.example", name: "Dee Fox", team: "Shops" }],
        changed: [{ email: null, name: "Ada Bell", team: "Sales" }],
        missing: [{ name: "Bo Lin" }],
        same: 1,
      });

      const gone = second.plan?.missing[0]?.id ?? "";

      await expect(
        addPeopleFromList({
          answers: {},
          company,
          // Somebody who isn't missing on the list never leaves by it, whatever is sent.
          left: [gone, world.people.nina.id],
          listId: second.listId,
        }),
      ).resolves.toStrictEqual({ data: { added: 1, changed: 1, left: 1 }, status: "ready" });

      const ada = await world.db.teamsPerson.findFirst({
        include: { groups: { include: { group: true } } },
        where: { email: "ada@finch.example" },
      });

      expect(ada?.groups.map(({ group }) => group.name)).toStrictEqual(["Sales"]);

      await undoPeopleFromList({ company, listId: second.listId });

      await expect(snapshot(world)).resolves.toStrictEqual(before);
    });
  });

  it("gives whoever it moves what their new team has, from the company's own day, and undoing gives back what they had", async () => {
    const world = await makeTeamsWorld();
    const { address: company, db, lifting, refunds } = world;
    // Whatever the hour, one of these is on another day than UTC.
    const timeZone = new Date().getUTCHours() < 11 ? "Pacific/Pago_Pago" : "Pacific/Kiritimati";
    await db.teamsCompany.updateMany({ data: { timeZone }, where: {} });

    const readAda = async () => {
      const ada = await db.teamsPerson.findFirstOrThrow({
        include: {
          groups: { include: { group: true } },
          messages: { where: { kind: "given" } },
          works: true,
        },
        where: { email: "ada@finch.example" },
      });

      return {
        given: ada.works.map(({ trainingId }) => trainingId),
        teams: ada.groups.map(({ group, joinedOn }) => ({ joinedOn, name: group.name })),
        told: ada.messages.map(({ about }) => about),
      };
    };

    const joinedOn = getDateInTimeZone({ date: new Date(), timeZone });

    await world.as("maya", async () => {
      const first = await readAs(world, "Name,Email,Team\nAda Bell,ada@finch.example,Support");
      await addPeopleFromList({ answers: {}, company, left: [], listId: first.listId });
      const second = await readAs(world, "Name,Email,Team\nAda Bell,ada@finch.example,Warehouse");
      await addPeopleFromList({ answers: {}, company, left: [], listId: second.listId });

      await expect(readAda()).resolves.toStrictEqual({
        given: [lifting.trainingId],
        teams: [{ joinedOn, name: "Warehouse" }],
        told: [lifting.assignmentId],
      });

      await undoPeopleFromList({ company, listId: second.listId });

      await expect(readAda()).resolves.toMatchObject({
        given: [refunds.trainingId],
        teams: [{ joinedOn, name: "Support" }],
      });
    });
  });

  it("puts nobody in before there's a plan, and everybody at once when it comes", async () => {
    const world = await makeTeamsWorld({ isPaid: false });
    const company = world.address;

    await world.as("maya", async () => {
      const { listId } = await readAs(
        world,
        "Name,Email,Start date\nAda Bell,ada@finch.example,\nBo Lin,bo@finch.example,\nCy Roe,cy@finch.example,2099-01-05",
      );

      await addPeopleFromList({ answers: {}, company, left: [], listId });

      const stays = { importId: listId, stays: { some: { toDay: null } } };

      await expect(world.db.teamsPerson.count({ where: stays })).resolves.toBe(0);

      await oweFirstInvitations(new Date());

      await expect(
        world.db.teamsMessage.count({ where: { person: { importId: listId } } }),
      ).resolves.toBe(0);

      await givePlan(world);
      await letWaitingIn(world.organizationId);

      await expect(world.db.teamsPerson.count({ where: stays })).resolves.toBe(2);
    });
  });

  it("writes again to whoever was invited at an email a list puts right, and to nobody who came", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;
    const { marcus, noah } = world.people;

    await world.db.teamsPerson.updateMany({
      data: { number: "101", userId: null },
      where: { id: noah.id },
    });

    await world.db.teamsPerson.updateMany({ data: { number: "102" }, where: { id: marcus.id } });

    await world.db.teamsMessage.createMany({
      data: [noah, marcus].map(({ id: personId }) => ({
        about: "start",
        day: new Date("2026-03-02"),
        kind: "invite",
        notBefore: new Date("2026-03-02"),
        personId,
        sentAt: new Date("2026-03-02"),
      })),
    });

    const owed = () =>
      world.db.teamsMessage.findMany({
        select: { personId: true },
        where: { kind: "invite", sentAt: null },
      });

    await world.as("maya", async () => {
      const read = await readAs(
        world,
        "Employee number,Name,Email\n101,Noah Fischer,noah.right@finch.example\n102,Marcus Lee,marcus.right@finch.example",
      );

      expect(read.plan).toMatchObject({ doubts: [] });

      await addPeopleFromList({ answers: {}, company, left: [], listId: read.listId });
    });

    await expect(owed()).resolves.toStrictEqual([{ personId: noah.id }]);
  });

  it("keeps the names of a list only while it can be undone", async () => {
    const world = await makeTeamsWorld();
    const company = world.address;

    const listId = await world.as("maya", async () => {
      const list = await readAs(world, "Name,Email\nAda Bell,ada@finch.example");
      await addPeopleFromList({ answers: {}, company, left: [], listId: list.listId });
      return list.listId;
    });

    const now = new Date();
    const list = { where: { id: listId } };

    const forgetAfter = async (days: number) => {
      const appliedAt = new Date(now.getTime() - days * MS_PER_DAY);
      await world.db.teamsImport.updateMany({ ...list, data: { appliedAt } });
      await forgetOldLists({ now });
      return world.db.teamsImport.findFirstOrThrow(list);
    };

    expect(JSON.stringify(await forgetAfter(29))).toContain("Ada Bell");
    await expect(forgetAfter(31)).resolves.toMatchObject({ made: null, rows: null });
    await expect(world.db.teamsPerson.count({ where: { importId: listId } })).resolves.toBe(1);
  });

  it("opens a file only for whoever runs it", async () => {
    const world = await makeTeamsWorld();

    await expect(
      world.as("leo", () =>
        readPeopleFrom({ company: world.address, list: { fileName: null, text: "Ada Bell" } }),
      ),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      world.as("maya", () =>
        readPeopleFrom({ company: world.address, list: { fileName: null, text: "1\n2\n3" } }),
      ),
    ).resolves.toStrictEqual({ reason: "nobodyFound", status: "refused" });
  });

  it("ends the way in sent to an email a list took back, and leaves an owner to an owner", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;
    const { nina, victor } = world.people;

    await world.db.teamsPerson.updateMany({
      data: { email: null, userId: null },
      where: { id: { in: [nina.id, victor.id] } },
    });

    const { listId } = await world.as("maya", async () => {
      const read = await readAs(
        world,
        "Name,Email\nNina Park,mine@else.example\nVictor Hale,me@else.example",
      );

      expect(read.plan?.doubts.map(({ first }) => first.name)).toStrictEqual([
        "Nina Park",
        "Victor Hale",
      ]);

      const answers = Object.fromEntries((read.plan?.doubts ?? []).map(({ id }) => [id, true]));
      await addPeopleFromList({ answers, company, left: [], listId: read.listId });
      return read;
    });

    const readEmails = () =>
      world.db.teamsPerson.findMany({
        orderBy: { name: "asc" },
        select: { email: true, inviteDigest: true, name: true },
        where: { id: { in: [nina.id, victor.id] } },
      });

    await expect(readEmails()).resolves.toStrictEqual([
      { email: "mine@else.example", inviteDigest: null, name: "Nina Park" },
      { email: null, inviteDigest: null, name: "Victor Hale" },
    ]);

    const cameByIt = await userFixture();

    await world.db.teamsPerson.updateMany({
      data: { inviteDigest: listId, userId: cameByIt.id },
      where: { id: nina.id },
    });

    await world.as("maya", () => undoPeopleFromList({ company, listId }));

    const ninas = await world.db.teamsPerson.findMany({
      orderBy: { createdAt: "asc" },
      select: { email: true, leftOn: true, userId: true },
      where: { name: "Nina Park" },
    });

    expect(ninas).toStrictEqual([
      { email: "mine@else.example", leftOn: expect.any(Date), userId: cameByIt.id },
      { email: null, leftOn: null, userId: null },
    ]);
  });

  it("adds a messy 1,200 a lot at a time, once each when a lot dies halfway, and undoes them from the middle", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;
    const { organizationId } = world;

    await world.db.teamsPerson.updateMany({
      data: { name: "Dan Cho" },
      where: { id: world.people.carla.id },
    });

    const before = await snapshot(world);

    await world.as("maya", async () => {
      const { listId, plan } = await readAs(world, payroll({ count: 1200, withoutEmail: 400 }));

      expect(plan).toMatchObject({
        doubts: [{ first: { name: "Dan Cho" }, second: { name: "Daniel Cho" } }],
      });

      expect(plan?.added).toHaveLength(1200);

      const press = () => addPeopleFromList({ answers: {}, company, left: [], listId });
      const pressed = await Promise.all([press(), press()]);

      expect(pressed.filter(({ status }) => status === "ready")).toHaveLength(1);
      await expect(press()).resolves.toStrictEqual({ reason: "alreadyAdded", status: "refused" });

      const added = { importId: listId };
      const inside = { ...added, stays: { some: { toDay: null } } };

      await expect(world.db.teamsPerson.count({ where: added })).resolves.toBe(400);

      const move = () => movePeople({ listId, organizationId });

      // Two runs of the same job take turns, and neither does the other's lot again.
      const finish = async (): Promise<void> => {
        const [one, two] = await Promise.all([move(), move()]);

        if (!one.isDone || !two.isDone) {
          await finish();
        }
      };

      await times(7, move);

      await expect(world.db.teamsPerson.count({ where: added })).resolves.toBe(1100);

      await dieMakingTeam(world, { act: move, name: LATE_TEAM });

      await expect(world.db.teamsPerson.count({ where: added })).resolves.toBe(1100);

      await finish();

      const people = await world.db.teamsPerson.findMany({ where: inside });

      expect(people).toHaveLength(1200);
      expect(new Set(people.map(({ name }) => name)).size).toBe(1200);

      await undoPeopleFromList({ company, listId });

      await expect(world.db.teamsPerson.count({ where: inside })).resolves.toBe(800);

      await finish();
    });

    await expect(snapshot(world)).resolves.toStrictEqual(before);
  }, 110_000);

  it("has who leads a team lead it once everybody on a long list is in", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;

    const lines = Array.from(
      { length: 120 },
      (_, index) => `Person ${letters(index)},long${index}@finch.example,Shops,${LAST}`,
    );

    await world.as("maya", async () => {
      const { listId } = await readAs(
        world,
        ["Name,Email,Team,Manager", ...lines, `${LAST},boss@finch.example,Shops,`].join("\n"),
      );

      await addPeopleFromList({ answers: {}, company, left: [], listId });
    });

    await expect(
      world.db.teamsGroupPerson.findMany({
        select: { person: { select: { name: true } } },
        where: { group: { name: "Shops" }, leads: true },
      }),
    ).resolves.toStrictEqual([{ person: { name: LAST } }]);
  });
});
