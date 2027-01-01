import { type Filter, asc, db, eq, foundRow, matching, sql, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { getDateInTimeZone } from "@zoonk/utils/time-zone";
import { describe, expect, it } from "vitest";
import { contractFixture } from "../../_test-utils/contract-fixture";
import { holdLock, waitForBlockedStatement } from "../../_test-utils/learner-lock";
import { actWhileDeciding } from "../_test-utils/act-while";
import { get } from "../_test-utils/ask-teams";
import { WORKBOOK_TYPE, makeWorkbook } from "../_test-utils/make-workbook";
import { readPeopleText } from "../_test-utils/read-people-text";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { systemDb } from "../access/system-db";
import { letWaitingIn } from "../people/let-waiting-in";
import { forgetOldLists } from "./forget-old-lists";
import {
  addAndNamePeople,
  addPeopleFromList,
  bringAndNamePeople,
  getPeopleList,
  getPeopleLists,
  readPeopleFrom,
  undoPeopleFromList,
} from "./import-people";
import { oweFirstInvitations } from "./let-in";
import { movePeople } from "./move-people";
import { writeListEmails } from "./people-list";

const FAMILIES = ["Silva", "Okafor", "Nowak", "Kaya", "Rossi", "Tanaka", "Dubois", "Weber"];
const GIVEN = ["Ana", "Bruno", "Clara", "Dario", "Elif", "Femi", "Greta", "Hugo", "Ines", "Jonas"];
const TEAMS = ["Support", "Shops", "Drivers", "Finance", "Sales", "Studio"];
const PEOPLE = 148;
const WITHOUT_EMAIL = 51;
const LAST = "Ruth Adler";
const LATE_TEAM = "Night shift";
const LATE_TEAM_FROM = 1100;

function payroll({ count = PEOPLE, withoutEmail = WITHOUT_EMAIL } = {}): string {
  const people = Array.from({ length: count - 1 }, (_, index) => {
    const given = GIVEN[index % GIVEN.length] ?? "";
    const family = `${FAMILIES[index % FAMILIES.length]}${letters(index)}`;
    const email = index < count - 1 - withoutEmail ? `p${index}@finch.example` : "";
    const team = index >= LATE_TEAM_FROM ? LATE_TEAM : TEAMS[index % TEAMS.length];
    return `${1000 + index};${family.toUpperCase()};${given};${email};${team};Leo Martins`;
  });

  return [
    "Finch Home;;;;;",
    "Person;;;Work;;",
    "ID / Matrícula;Last name / Apellido / Sobrenome;First name / Nombre de pila;Email / Correo;Team / Equipo;Manager",
    ...people,
    "1000;SILVAAAA;Ana;p0@finch.example;Finance;Leo Martins",
    ";Cho;Daniel;daniel@finch.example;Drivers;Elena Petrova",
    ";;;;;",
    `Total;${count};;;;`,
  ].join("\r\n");
}

/** So everybody has a name of their own. */
function letters(index: number): string {
  return [index, Math.floor(index / 26), Math.floor(index / 676)]
    .map((part) => String.fromCodePoint(97 + (part % 26)))
    .join("");
}

const givePlan = ({ organizationId }: TeamsWorld) => contractFixture({ organizationId });

async function readAs(world: TeamsWorld, text: string) {
  const company = world.address;

  const listId = await readPeopleText({ company, text });
  const plan = await getPeopleList({ company, listId });
  return { listId, plan: plan.status === "ready" ? plan.data : null };
}

const changePerson = (world: TeamsWorld, personId: string, changes: object) =>
  world.db.update(tables.teamsPeople).set(changes).where(eq(tables.teamsPeople.id, personId));

async function snapshot(world: TeamsWorld) {
  const [groups, members, people, stays] = await Promise.all([
    world.db.query.teamsGroups.findMany({
      columns: { id: true, name: true },
      orderBy: { id: "asc" },
    }),
    world.db.query.teamsGroupPeople.findMany({
      columns: { groupId: true, leads: true, personId: true },
      orderBy: (row) => [asc(row.groupId), asc(row.personId)],
    }),
    world.db.query.teamsPeople.findMany({
      columns: { email: true, id: true, leftOn: true, name: true, number: true, place: true },
      orderBy: { id: "asc" },
    }),
    world.db.query.teamsStays.findMany({
      columns: { id: true, personId: true, toDay: true },
      orderBy: { id: "asc" },
    }),
  ]);

  return { groups, members, people, stays };
}

async function times(count: number, act: () => Promise<unknown>): Promise<void> {
  if (count > 0) {
    await act();
    await times(count - 1, act);
  }
}

/**
 * The lot waits for a team somebody else is making, with its people already written, and its connection is
 * cut there. The team is never made.
 */
async function dieMakingTeam(
  world: TeamsWorld,
  { act, name }: { act: () => Promise<unknown>; name: string },
) {
  const making = holdLock({
    beforeCommit: () => Promise.reject(new Error("Never made")),
    lock: (tx) =>
      systemDb(tx, world.organizationId)
        .insert(tables.teamsGroups)
        .values({ name })
        .returning()
        .then(foundRow),
  });

  const holder = await making.pid;
  const dying = safeAsync(act);
  await waitForBlockedStatement(holder, /teams_groups/u);

  await db.execute(sql`
    SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE ${holder}::int = ANY(pg_blocking_pids(pid))
  `);

  const { error } = await dying;

  expect(String(error?.cause)).toMatch(/terminat|closed/iu);

  making.release();

  await expect(making.done).rejects.toThrow("Never made");
}

describe("bringing people from a list", () => {
  it("adds everybody with an email from a messy file, once somebody typed the missing ones, and undoing leaves nothing behind", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const before = await snapshot(world);
    const company = world.address;

    await world.as("maya", async () => {
      const { listId, plan } = await readAs(world, payroll());

      expect(plan).toMatchObject({ changed: [], missing: [] });
      expect(plan?.added).toHaveLength(97);
      expect(plan?.needEmail).toHaveLength(51);

      const [first, second, third] = plan?.needEmail ?? [];

      await get(world, {
        capability: writeListEmails,
        sent: {
          emails: {
            [String(first?.row)]: " First@Finch.example ",
            // Somebody else's, and one with a slip.
            [String(second?.row)]: "p0@finch.example",
            [String(third?.row)]: "third@finch",
          },
          listId,
        },
      });

      const again = await getPeopleList({ company, listId });

      expect(again).toMatchObject({
        data: {
          needEmail: expect.arrayContaining([
            { ...second, isOf: plan?.added[0]?.name, written: "p0@finch.example" },
            { ...third, written: "third@finch" },
          ]),
        },
        status: "ready",
      });

      // Their two lines are one person, in both teams.
      expect(plan?.added[0]).toMatchObject({
        email: "p0@finch.example",
        teams: [TEAMS[0], "Finance"],
      });

      const pressed = await Promise.all(
        [1, 2].map(() => addPeopleFromList({ answers: {}, company, left: [], listId })),
      );

      expect(pressed.filter(({ status }) => status === "ready")).toHaveLength(1);

      const added = await world.db.query.teamsPeople.findMany({
        where: { importId: listId },
        with: { groups: true, stays: true },
      });

      expect(added).toHaveLength(98);
      expect(added.map(({ email }) => email)).toContain("first@finch.example");
      expect(added.every(({ stays }) => stays.length === 1 && stays[0]?.toDay === null)).toBe(true);
      expect(added.find(({ number }) => number === "1000")?.groups).toHaveLength(2);

      const invited = await oweFirstInvitations(new Date());

      expect(invited).toBeGreaterThanOrEqual(98);

      await expect(
        world.db.$count(
          tables.teamsMessages,
          matching.teamsMessages({ kind: "invite", person: { importId: listId } }),
        ),
      ).resolves.toBe(98);

      await expect(getPeopleLists({ company })).resolves.toMatchObject({
        data: [{ added: 0 }, { added: 98, id: listId }].toSorted((a, b) => b.added - a.added),
      });

      await expect(undoPeopleFromList({ company, listId })).resolves.toStrictEqual({
        data: { removed: 98 },
        status: "ready",
      });
    });

    await expect(snapshot(world)).resolves.toStrictEqual(before);
  }, 90_000);

  it("adds nobody who was taken out, and makes no team that was", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;

    await world.as("maya", async () => {
      const { listId, plan } = await readAs(
        world,
        "Lakeside staff;;\n;;\nName;Email;Team\nAda Bell;ada@finch.example;Bar\nBo Lin;bo@finch.example;Cellar\nCy Roe;cy@finch.example;Shops",
      );

      const [, bo] = plan?.added ?? [];
      const bar = plan?.newTeams.find(({ name }) => name === "Bar");

      await expect(
        addPeopleFromList({
          answers: {},
          company,
          left: [],
          listId,
          out: [String(bo?.row), bar?.id ?? ""],
        }),
      ).resolves.toStrictEqual({ data: { added: 2, changed: 0, left: 0 }, status: "ready" });

      const added = await world.db.query.teamsPeople.findMany({
        orderBy: { name: "asc" },
        where: { importId: listId },
        with: { groups: { with: { group: { columns: { name: true } } } } },
      });

      expect(
        added.map(({ groups, name }) => [name, groups.map(({ group }) => group.name)]),
      ).toStrictEqual([
        ["Ada Bell", []],
        ["Cy Roe", ["Shops"]],
      ]);

      await expect(
        world.db.query.teamsGroups.findMany({ where: { name: { in: ["Bar", "Cellar"] } } }),
      ).resolves.toStrictEqual([]);
    });
  }, 30_000);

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
        added: [{ email: "dee@finch.example", name: "Dee Fox", teams: ["Shops"] }],
        changed: [{ email: null, name: "Ada Bell", teams: ["Sales"] }],
        missing: [{ name: "Bo Lin" }],
        same: 1,
      });

      const gone = second.plan?.missing[0]?.id ?? "";

      await expect(
        addPeopleFromList({
          answers: {},
          company,
          left: [gone, world.people.nina.id],
          listId: second.listId,
        }),
      ).resolves.toStrictEqual({ data: { added: 1, changed: 1, left: 1 }, status: "ready" });

      const ada = await world.db.query.teamsPeople.findFirst({
        where: { email: "ada@finch.example" },
        with: { groups: { with: { group: true } } },
      });

      expect(ada?.groups.map(({ group }) => group.name)).toStrictEqual(["Sales"]);

      await undoPeopleFromList({ company, listId: second.listId });

      await expect(snapshot(world)).resolves.toStrictEqual(before);
    });
  });

  it("gives whoever it moves what their new team has, from the company's own day, and undoing gives back what they had", async () => {
    const world = await makeTeamsWorld();
    const { address: company, db: client, lifting, refunds } = world;
    // Whatever the hour, one of these is on another day than UTC.
    const timeZone = new Date().getUTCHours() < 11 ? "Pacific/Pago_Pago" : "Pacific/Kiritimati";
    await client.update(tables.teamsCompanies).set({ timeZone });

    const readAda = async () => {
      const ada = foundRow(
        await client.query.teamsPeople.findFirst({
          where: { email: "ada@finch.example" },
          with: {
            groups: { with: { group: true } },
            messages: { where: { kind: "given" } },
            works: true,
          },
        }),
      );

      return {
        given: ada.works.map(({ trainingId }) => trainingId),
        teams: ada.groups.map(({ group, joinedOn }) => ({ joinedOn, name: group.name })),
        told: ada.messages.map(({ about }) => ada.works.find(({ id }) => id === about)?.trainingId),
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
        told: [lifting.trainingId],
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

      const stays = {
        importId: listId,
        stays: { toDay: { isNull: true } },
      } satisfies Filter<"teamsPeople">;

      await expect(world.db.$count(tables.teamsPeople, matching.teamsPeople(stays))).resolves.toBe(
        0,
      );

      await oweFirstInvitations(new Date());

      await expect(
        world.db.$count(
          tables.teamsMessages,
          matching.teamsMessages({ person: { importId: listId } }),
        ),
      ).resolves.toBe(0);

      await givePlan(world);
      await letWaitingIn(world.organizationId);

      await expect(world.db.$count(tables.teamsPeople, matching.teamsPeople(stays))).resolves.toBe(
        2,
      );
    });
  });

  it("invites everybody else when a company is deleted meanwhile", async () => {
    const [world, deleted] = await Promise.all([makeTeamsWorld(), makeTeamsWorld()]);

    await Promise.all(
      [world, deleted].map(({ db: client, people }) =>
        client
          .update(tables.teamsPeople)
          .set({ userId: null })
          .where(eq(tables.teamsPeople.id, people.noah.id)),
      ),
    );

    await actWhileDeciding({
      act: () => oweFirstInvitations(new Date()),
      decide: ({ db: client }) => client.delete(tables.teamsCompanies),
      organizationId: deleted.organizationId,
    });

    await expect(
      world.db.$count(
        tables.teamsMessages,
        matching.teamsMessages({ kind: "invite", personId: world.people.noah.id }),
      ),
    ).resolves.toBe(1);
  });

  it("writes again to whoever was invited at an email a list puts right, and to nobody who came", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;
    const { marcus, noah } = world.people;

    await world.db
      .update(tables.teamsPeople)
      .set({ number: "101", userId: null })
      .where(eq(tables.teamsPeople.id, noah.id));

    await world.db
      .update(tables.teamsPeople)
      .set({ number: "102" })
      .where(eq(tables.teamsPeople.id, marcus.id));

    await world.db
      .insert(tables.teamsMessages)
      .values(
        [noah, marcus].map(({ id: personId }) => ({
          about: "start",
          day: new Date("2026-03-02"),
          kind: "invite",
          notBefore: new Date("2026-03-02"),
          personId,
          sentAt: new Date("2026-03-02"),
        })),
      );

    const owed = () =>
      world.db.query.teamsMessages.findMany({
        columns: { personId: true },
        where: { kind: "invite", sentAt: { isNull: true } },
      });

    await world.as("maya", async () => {
      const read = await readAs(
        world,
        "Employee number,Name,Email\n101,Noah Fischer,noah.right@finch.example\n102,Marcus Lee,marcus.right@finch.example",
      );

      await addPeopleFromList({ answers: {}, company, left: [], listId: read.listId });
    });

    await expect(owed()).resolves.toStrictEqual([{ personId: noah.id }]);
  });

  it.each([
    { emails: 1, isSame: true },
    { emails: 2, isSame: false },
  ])(
    "asks whether somebody typed by the name of a person who's there is them, and names whom it meant (same: $isSame)",
    async ({ emails, isSame }) => {
      const world = await makeTeamsWorld();
      await givePlan(world);
      const company = world.address;
      const { noah } = world.people;

      const personIds = await world.as("maya", async () => {
        const brought = await bringAndNamePeople({
          company,
          people: [{ email: "noah.other@finch.example", name: "noah fischer" }],
        });

        const list =
          brought.status === "ready" && "list" in brought.data ? brought.data.list : null;

        expect(list?.namesakes).toMatchObject([
          { email: "noah.other@finch.example", person: { email: noah.email, id: noah.id } },
        ]);

        const named = await addAndNamePeople({
          answers: { [list?.namesakes[0]?.id ?? ""]: isSame },
          company,
          left: [],
          listId: list?.id ?? "",
        });

        return named.status === "ready" ? named.data.personIds : [];
      });

      const noahs = await world.db.query.teamsPeople.findMany({
        columns: { email: true, id: true },
        where: { name: { ilike: "noah fischer" } },
      });

      expect(noahs).toHaveLength(emails);
      expect(personIds).toHaveLength(1);
      expect(personIds.includes(noah.id)).toBe(isSame);

      // Whoever logged in keeps their own email, whatever was typed.
      expect(noahs.find(({ id }) => id === noah.id)?.email).toBe(noah.email);
    },
  );

  it("keeps the names of a list only while it can be undone", async () => {
    const world = await makeTeamsWorld();
    const company = world.address;

    const listId = await world.as("maya", async () => {
      const list = await readAs(world, "Name,Email\nAda Bell,ada@finch.example");
      await addPeopleFromList({ answers: {}, company, left: [], listId: list.listId });
      return list.listId;
    });

    // It goes over every company there is, and no other test has a list from before then.
    const now = new Date("2001-06-01");

    const forgetAfter = async (days: number) => {
      const appliedAt = new Date(now.getTime() - days * MS_PER_DAY);

      await world.db
        .update(tables.teamsImports)
        .set({ appliedAt })
        .where(eq(tables.teamsImports.id, listId));

      await forgetOldLists({ now });
      return world.db.query.teamsImports.findFirst({ where: { id: listId } });
    };

    expect(JSON.stringify(await forgetAfter(29))).toContain("Ada Bell");
    await expect(forgetAfter(31)).resolves.toMatchObject({ made: null, rows: null });

    await expect(
      world.db.$count(tables.teamsPeople, eq(tables.teamsPeople.importId, listId)),
    ).resolves.toBe(1);
  });

  it("reads a workbook whole or not at all, and never says somebody on its last sheet is missing", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const { address: company } = world;

    const send = (tabs: Parameters<typeof makeWorkbook>[0]) =>
      readPeopleFrom({
        company,
        list: { bytes: makeWorkbook(tabs), contentType: WORKBOOK_TYPE, fileName: "Branches.xlsx" },
      });

    await world.as("maya", async () => {
      const listId = await readPeopleText({
        company,
        text: "Name,Email\nAda Bell,ada@finch.example\nOlga Reis,olga@finch.example",
      });

      await addPeopleFromList({ answers: {}, company, left: [], listId });

      const branches = Array.from({ length: 13 }, (_, index) => ({
        name: `Branch ${index + 1}`,
        rows: [
          ["Name", "Email"],
          index === 12
            ? ["Ada Bell", "ada@finch.example"]
            : [`Ed Green${index}`, `ed${index}@finch.example`],
        ],
      }));

      const sent = await send(branches);

      const plan = await getPeopleList({
        company,
        listId: sent.status === "ready" ? sent.data.id : "",
      });

      const named = plan.status === "ready" ? plan.data.missing.map(({ name }) => name) : [];

      expect(named).toContain("Olga Reis");
      expect(named).not.toContain("Ada Bell");

      const long = Array.from({ length: 3500 }, (_, index) => [`Ed Green${index}`]);

      await expect(
        send([
          { name: "One", rows: long },
          { name: "Two", rows: long },
        ]),
      ).resolves.toStrictEqual({ reason: "tooLong", status: "refused" });
    });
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
    const { marcus, nina, noah, victor } = world.people;

    await changePerson(world, noah.id, { role: "owns" });
    await changePerson(world, marcus.id, { number: "1", userId: null });
    await changePerson(world, nina.id, { number: "2", userId: null });
    await changePerson(world, victor.id, { number: "3", userId: null });

    const before = await world.db.query.teamsPeople.findFirst({ where: { id: marcus.id } });

    const { listId } = await world.as("maya", async () => {
      const read = await readAs(
        world,
        [
          "Name,Email,Employee number",
          "Marcus Lee,marcus@else.example,1",
          "Nina Park,nina@else.example,2",
          "Victor Hale,victor@else.example,3",
        ].join("\n"),
      );

      await addPeopleFromList({ answers: {}, company, left: [], listId: read.listId });
      return read;
    });

    const readEmails = () =>
      world.db.query.teamsPeople.findMany({
        columns: { email: true, inviteDigest: true, userId: true },
        orderBy: { name: "asc" },
        where: { id: { in: [marcus.id, nina.id, victor.id] } },
      });

    await expect(readEmails()).resolves.toStrictEqual([
      { email: "marcus@else.example", inviteDigest: null, userId: null },
      { email: "nina@else.example", inviteDigest: null, userId: null },
      { email: victor.email, inviteDigest: null, userId: null },
    ]);

    const cameByIt = await userFixture();
    await changePerson(world, marcus.id, { inviteDigest: listId });
    await changePerson(world, nina.id, { userId: cameByIt.id });

    await world.as("maya", () => undoPeopleFromList({ company, listId }));

    // One that somebody logs in with by now is theirs.
    await expect(readEmails()).resolves.toStrictEqual([
      { email: before?.email, inviteDigest: null, userId: null },
      { email: "nina@else.example", inviteDigest: null, userId: cameByIt.id },
      { email: victor.email, inviteDigest: null, userId: null },
    ]);
  });

  it("undoes the rest of a list when somebody else has an old email or number by now", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;
    const { marcus, nina, victor } = world.people;

    await changePerson(world, marcus.id, { number: "1", userId: null });
    await changePerson(world, nina.id, { number: "2", place: "Porto" });

    const freed = foundRow(
      await world.db.query.teamsPeople.findFirst({ where: { id: marcus.id } }),
    ).email;

    await world.as("maya", async () => {
      const { listId } = await readAs(
        world,
        `Name,Email,Employee number,Location\nMarcus Lee,marcus@else.example,1,\nNina Park,${nina.email},3,Lisbon`,
      );

      await addPeopleFromList({ answers: {}, company, left: [], listId });
      await changePerson(world, victor.id, { email: freed, number: "2", userId: null });
      await undoPeopleFromList({ company, listId });

      await expect(
        world.db.query.teamsImports.findFirst({ columns: { made: true }, where: { id: listId } }),
      ).resolves.toStrictEqual({ made: null });
    });

    await expect(
      world.db.query.teamsPeople.findMany({
        columns: { email: true, number: true, place: true },
        orderBy: { name: "asc" },
        where: { id: { in: [marcus.id, nina.id, victor.id] } },
      }),
    ).resolves.toMatchObject([
      { email: "marcus@else.example", number: "1" },
      { email: nina.email, number: "3", place: "Porto" },
      { email: freed, number: "2" },
    ]);
  });

  it("keeps both of two emails typed for a list at once", async () => {
    const world = await makeTeamsWorld();

    const listId = await world.as("maya", () =>
      readPeopleText({ company: world.address, text: "Name,Email\nAda Bell,\nBo Lin," }),
    );

    const open = holdLock({
      lock: (tx) =>
        tx.execute(sql`SELECT 1 FROM teams_imports WHERE id = ${listId}::uuid FOR UPDATE`),
    });

    const holder = await open.pid;

    const typed = Promise.all(
      ["ada@finch.example", "bo@finch.example"].map((email, row) =>
        get(world, {
          capability: writeListEmails,
          sent: { emails: { [String(row)]: email }, listId },
        }),
      ),
    );

    await waitForBlockedStatement(holder, /teams_imports/u, 2);
    open.release();
    await Promise.all([open.done, typed]);

    const plan = await world.as("maya", () => getPeopleList({ company: world.address, listId }));

    expect(plan).toMatchObject({ data: { needEmail: [] }, status: "ready" });
  });

  it("adds a messy 1,200 a lot at a time, once each when a lot dies halfway, and undoes them from the middle", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const before = await snapshot(world);
    const company = world.address;
    const { organizationId } = world;

    await world.as("maya", async () => {
      const { listId, plan } = await readAs(world, payroll({ count: 1200, withoutEmail: 0 }));

      expect(plan?.added).toHaveLength(1200);

      const press = () => addPeopleFromList({ answers: {}, company, left: [], listId });
      const pressed = await Promise.all([press(), press()]);

      expect(pressed.filter(({ status }) => status === "ready")).toHaveLength(1);
      await expect(press()).resolves.toStrictEqual({ reason: "alreadyAdded", status: "refused" });

      const added = { importId: listId } satisfies Filter<"teamsPeople">;

      const inside = {
        ...added,
        stays: { toDay: { isNull: true } },
      } satisfies Filter<"teamsPeople">;

      await expect(world.db.$count(tables.teamsPeople, matching.teamsPeople(added))).resolves.toBe(
        400,
      );

      const move = () => movePeople({ listId, organizationId });

      const finish = async (): Promise<void> => {
        const [one, two] = await Promise.all([move(), move()]);

        if (!one.isDone || !two.isDone) {
          await finish();
        }
      };

      await times(7, move);

      await expect(world.db.$count(tables.teamsPeople, matching.teamsPeople(added))).resolves.toBe(
        1100,
      );

      await dieMakingTeam(world, { act: move, name: LATE_TEAM });

      await expect(world.db.$count(tables.teamsPeople, matching.teamsPeople(added))).resolves.toBe(
        1100,
      );

      await finish();

      const people = await world.db.query.teamsPeople.findMany({ where: inside });

      expect(people).toHaveLength(1200);
      expect(new Set(people.map(({ name }) => name)).size).toBe(1200);

      await undoPeopleFromList({ company, listId });

      await expect(world.db.$count(tables.teamsPeople, matching.teamsPeople(inside))).resolves.toBe(
        800,
      );

      await finish();
    });

    await expect(snapshot(world)).resolves.toStrictEqual(before);
  }, 110_000);

  it("lets a manager a later list names lead who was there already, and undoing takes back just that", async () => {
    const world = await makeTeamsWorld();
    await givePlan(world);
    const company = world.address;
    const list = "Name,Email,Team,Manager\nAda Bell,ada@finch.example,North";

    const whoLeads = async () => {
      const leads = await world.db.query.teamsGroupPeople.findMany({
        columns: {},
        where: { group: { name: "North" }, leads: true },
        with: { person: { columns: { name: true } } },
      });

      return leads.map(({ person }) => person.name).toSorted();
    };

    await world.as("maya", async () => {
      const first = await readAs(world, `${list},Leo Martins`);
      await addPeopleFromList({ answers: {}, company, left: [], listId: first.listId });
      const before = await snapshot(world);

      const second = await readAs(
        world,
        `${list},Elena Petrova\nElena Petrova,elena.petrova@finch.example,Warehouse,`,
      );

      expect(second.plan).toMatchObject({
        added: [],
        changed: [],
        leads: [{ name: "Elena Petrova", team: "North" }],
        same: 1,
      });

      await addPeopleFromList({ answers: {}, company, left: [], listId: second.listId });

      await expect(whoLeads()).resolves.toStrictEqual(["Elena Petrova", "Leo Martins"]);

      await undoPeopleFromList({ company, listId: second.listId });

      await expect(snapshot(world)).resolves.toStrictEqual(before);
    });
  });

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
      world.db.query.teamsGroupPeople.findMany({
        columns: {},
        where: { group: { name: "Shops" }, leads: true },
        with: { person: { columns: { name: true } } },
      }),
    ).resolves.toStrictEqual([{ person: { name: LAST } }]);
  });
});
