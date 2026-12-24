import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it } from "vitest";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { forgetOldLists } from "./forget-old-lists";
import {
  addPeopleFromList,
  getPeopleList,
  getPeopleLists,
  readPeopleFrom,
  undoPeopleFromList,
} from "./import-people";
import { letWaitingIn, oweFirstInvitations } from "./let-in";
import { movePeople } from "./move-people";

const FAMILIES = ["Silva", "Okafor", "Nowak", "Kaya", "Rossi", "Tanaka", "Dubois", "Weber"];
const GIVEN = ["Ana", "Bruno", "Clara", "Dario", "Elif", "Femi", "Greta", "Hugo", "Ines", "Jonas"];
const TEAMS = ["Support", "Shops", "Drivers", "Finance", "Sales", "Studio"];
const PEOPLE = 148;
const WITHOUT_EMAIL = 52;

/**
 * A payroll file as they come: a title, a row of groups over the headers, headers in three languages, a total at
 * the end, one person on two lines and two who may be one.
 */
function payroll(): string {
  const people = Array.from({ length: PEOPLE - 1 }, (_, index) => {
    const given = GIVEN[index % GIVEN.length] ?? "";
    const family = `${FAMILIES[index % FAMILIES.length]}${String.fromCodePoint(97 + (index % 26))}${String.fromCodePoint(97 + Math.floor(index / 26))}`;
    const email = index < PEOPLE - WITHOUT_EMAIL ? `p${index}@finch.example` : "";
    return `${1000 + index};${family.toUpperCase()};${given};${email};${TEAMS[index % TEAMS.length]};Leo Martins`;
  });

  return [
    "Finch Home;;;;;",
    "Person;;;Work;;",
    "ID / Matrícula;Last name / Apellido / Sobrenome;First name / Nombre de pila;Email / Correo;Team / Equipo;Manager",
    ...people,
    "1000;SILVAAA;Ana;p0@finch.example;Finance;Leo Martins",
    ";Cho;Daniel;;Drivers;Elena Petrova",
    ";;;;;",
    "Total;148;;;;",
  ].join("\r\n");
}

const LAST = "Ruth Adler";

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
        added: 148,
        changed: [],
        doubts: [
          {
            first: { name: "Dan Cho", team: "Warehouse" },
            second: { name: "Daniel Cho", team: "Drivers" },
          },
        ],
        missing: [],
        people: 148,
        teams: 6,
        withoutEmail: 52,
      });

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
        added: 1,
        changed: [{ name: "Ada Bell" }],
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

  it("adds 1,200 a lot at a time, goes on where it stopped, and undoes them from the middle", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;
    const { organizationId } = world;
    const before = await snapshot(world);

    const lines = Array.from(
      { length: 1200 },
      (_, index) => `Person ${letters(index)},long${index}@finch.example,Shops,${LAST}`,
    );

    await world.as("maya", async () => {
      const { listId, plan } = await readAs(
        world,
        ["Name,Email,Team,Manager", ...lines, `${LAST},boss@finch.example,Shops,`].join("\n"),
      );

      expect(plan).toMatchObject({ added: 1201, doubts: [] });

      await addPeopleFromList({ answers: {}, company, left: [], listId });

      await expect(getPeopleLists({ company })).resolves.toMatchObject({
        data: expect.arrayContaining([
          expect.objectContaining({ done: 400, id: listId, state: "adding", total: 1201 }),
        ]),
      });

      // Two runs of the same job take turns, and neither does the other's lot again.
      const finish = async (): Promise<void> => {
        const [one, two] = await Promise.all(
          [1, 2].map(() => movePeople({ listId, organizationId })),
        );

        if (!one?.isDone || !two?.isDone) {
          await finish();
        }
      };

      await finish();

      const inside = { importId: listId, stays: { some: { toDay: null } } };

      await expect(world.db.teamsPerson.count({ where: inside })).resolves.toBe(1201);

      await expect(
        world.db.teamsGroupPerson.findMany({
          select: { person: { select: { name: true } } },
          where: { group: { name: "Shops" }, leads: true },
        }),
      ).resolves.toStrictEqual([{ person: { name: LAST } }]);

      await undoPeopleFromList({ company, listId });

      await expect(world.db.teamsPerson.count({ where: inside })).resolves.toBe(801);

      await finish();
    });

    await expect(snapshot(world)).resolves.toStrictEqual(before);
  }, 110_000);
});
