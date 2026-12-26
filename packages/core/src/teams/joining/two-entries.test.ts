import { randomUUID } from "node:crypto";
import { type TeamsPerson, asc, db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ask, get } from "../_test-utils/ask-teams";
import { invitePerson } from "../_test-utils/invite-person";
import { provenUser, signedInAs } from "../_test-utils/sign-in";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeLastDay } from "../leaving/change-last-day";
import { changeGroupPeople } from "../people/change-group-people";
import { listPeople } from "../people/list-people";
import { listWhoLeft } from "../people/list-who-left";
import { joinPeople, listSamePeople } from "../people/same-people";
import { openStay } from "../people/stays";
import { approvePeople, listWaitingPeople } from "./answer-people";
import { applyPeopleList } from "./apply-people-list";
import { joinWithLink } from "./ask-to-join";
import { readPeopleFrom } from "./import-people";
import { acceptInvitation, readInvitation } from "./invitation";
import { listJoinLinks, makeJoinLink } from "./join-links";
import { movePeople } from "./move-people";
import { listPeopleLists } from "./people-list";
import { digestToken, newToken } from "./tokens";
import { undoPeopleList } from "./undo-people-list";

const TODAY = new Date("2027-04-14");

const goTo = (day: string) =>
  vi.useFakeTimers({ now: new Date(`${day}T15:00:00Z`), toFake: ["Date"] });

const passMinute = () => vi.setSystemTime(Date.now() + MS_PER_MINUTE);

async function makeLink(world: TeamsWorld) {
  const { path } = await get(world, {
    capability: makeJoinLink,
    sent: { groupId: world.groupId("Support"), maxPeople: 5 },
  });

  return path.slice("/j/".length);
}

/** As a list adds somebody: a yes, a place from that day, and an invitation on its way. */
async function invite(world: TeamsWorld, attrs: Partial<TeamsPerson> = {}) {
  const {
    person: { id },
    token,
  } = await invitePerson(world, { name: "Noah Reyes", ...attrs });

  await get(world, {
    capability: changeGroupPeople,
    sent: { groups: [{ add: [id], groupId: world.groupId("Warehouse") }] },
  });

  await db.transaction((tx) =>
    openStay(tx, { now: new Date(), organizationId: world.organizationId, personId: id }),
  );

  return { id, token };
}

const askToJoin = (userId: string, token: string) =>
  signedInAs(userId, () => joinWithLink({ locale: "en", name: "Noah Reis", token }));

const press = (userId: string, token: string) =>
  signedInAs(userId, () => acceptInvitation(token, "en"));

const isIn = ({ address }: TeamsWorld) => ({ address, status: "in" });
const waits = ({ organizationId }: TeamsWorld) => ({ companyId: organizationId, status: "waits" });

async function readNoahs(world: TeamsWorld) {
  const { people } = await get(world, { capability: listPeople, sent: { search: "Noah Re" } });
  const waiting = await get(world, { capability: listWaitingPeople });

  return {
    asks: waiting.filter(({ name }) => name === "Noah Reis").length,
    people: people.map(({ groups, hasCome, role }) => ({
      groups: groups.map(({ name }) => name).toSorted(),
      hasCome,
      role,
    })),
  };
}

const letIn = async (world: TeamsWorld, userId: string) => {
  const { id } = foundRow(await world.db.query.teamsPeople.findFirst({ where: { userId } }));
  await get(world, { capability: approvePeople, sent: { personIds: [id] } });
  return id;
};

/** Every day somebody of these was charged for, once for each entry that has it. */
async function listDays(world: TeamsWorld, personIds: readonly string[], until = TODAY) {
  const stays = await world.db.query.teamsStays.findMany({
    orderBy: (row) => [asc(row.fromDay)],
    where: { personId: { in: [...personIds] } },
  });

  return stays
    .flatMap(({ fromDay, toDay }) => {
      const last = toDay ?? until;
      const count = (Number(last) - Number(fromDay)) / Number(addDays(new Date(0), 1)) + 1;
      return Array.from({ length: count }, (_, index) => toIsoDay(addDays(fromDay, index)));
    })
    .toSorted();
}

const ONE_NOAH = {
  asks: 0,
  people: [{ groups: ["Support", "Warehouse"], hasCome: true, role: "writes" }],
};

describe("somebody who asked to join and was invited too", () => {
  it.each(["link", "invitation"] as const)(
    "comes in by the invitation as one person when the %s came first",
    async (first) => {
      const world = await makeTeamsWorld();
      const [{ id: userId }, link] = await Promise.all([userFixture(), makeLink(world)]);

      const asked = first === "link" ? await askToJoin(userId, link) : null;
      const { id, token } = await invite(world, { role: "writes" });

      expect(asked ?? (await askToJoin(userId, link))).toStrictEqual(waits(world));

      const days = await listDays(world, [id]);

      await expect(press(userId, token)).resolves.toStrictEqual(isIn(world));
      await expect(readNoahs(world)).resolves.toStrictEqual(ONE_NOAH);
      await expect(listDays(world, [id])).resolves.toStrictEqual(days);

      // What the link's team was given and what the invitation's was.
      const works = await world.db.query.teamsWorks.findMany({ where: { personId: id } });
      const courses = new Set(works.map(({ trainingId }) => trainingId));

      expect(courses).toContain(world.refunds.trainingId);
      expect(courses).toContain(world.lifting.trainingId);

      const [{ joined } = { joined: 0 }] = await get(world, { capability: listJoinLinks });

      expect(joined).toBe(1);

      await expect(signedInAs(userId, () => readInvitation(token))).resolves.toStrictEqual(
        isIn(world),
      );
    },
  );

  it("comes in by the link itself once the company named the email they proved", async () => {
    const world = await makeTeamsWorld();
    const email = `noah-${randomUUID()}@finch.example`;
    const [{ id: userId }, link] = await Promise.all([provenUser({ email }), makeLink(world)]);
    await askToJoin(userId, link);
    await invite(world, { email, role: "writes" });

    await expect(askToJoin(userId, link)).resolves.toStrictEqual(isIn(world));
    await expect(readNoahs(world)).resolves.toStrictEqual(ONE_NOAH);
  });

  it("is in once, whichever of two presses came first", async () => {
    const world = await makeTeamsWorld();
    const [{ id: userId }, link] = await Promise.all([userFixture(), makeLink(world)]);
    await askToJoin(userId, link);
    const { token } = await invite(world, { role: "writes" });

    const both = await signedInAs(userId, () =>
      Promise.all([acceptInvitation(token, "en"), acceptInvitation(token, "en")]),
    );

    expect(both).toStrictEqual([isIn(world), isIn(world)]);

    await expect(press(userId, token)).resolves.toStrictEqual(isIn(world));
    await expect(readNoahs(world)).resolves.toStrictEqual(ONE_NOAH);
  });

  it("goes on waiting when the invitation ended or somebody else used it", async () => {
    const world = await makeTeamsWorld();

    const [{ id: userId }, colleague, link] = await Promise.all([
      userFixture(),
      userFixture(),
      makeLink(world),
    ]);

    await askToJoin(userId, link);
    const late = await invite(world, { inviteEndsAt: new Date("2026-01-01") });

    await expect(press(userId, late.token)).resolves.toStrictEqual({ status: "ended" });

    const { token } = await invite(world);

    await expect(press(colleague.id, token)).resolves.toStrictEqual(isIn(world));
    await expect(press(userId, token)).resolves.toStrictEqual({ status: "ended" });
    await expect(readNoahs(world)).resolves.toMatchObject({ asks: 1 });
  });

  it("waits only for their first day, which nobody took back", async () => {
    const world = await makeTeamsWorld();
    const [{ id: userId }, link] = await Promise.all([userFixture(), makeLink(world)]);
    await askToJoin(userId, link);
    const { id, token } = await invite(world, { firstDay: new Date("2099-01-04") });

    await expect(press(userId, token)).resolves.toStrictEqual(waits(world));

    await expect(
      world.db.query.teamsPeople.findFirst({ where: { userId } }),
    ).resolves.toMatchObject({
      approvedAt: expect.any(Date),
      firstDay: new Date("2099-01-04"),
      id,
    });

    await expect(readNoahs(world)).resolves.toMatchObject({ asks: 0, people: [{}] });
  });
});

const putOnList = async (world: TeamsWorld, name: string, attrs: Partial<TeamsPerson> = {}) =>
  (await invite(world, { email: null, inviteDigest: null, name, ...attrs })).id;

const come = async (world: TeamsWorld, name: string) => {
  const [{ id: userId }, token] = await Promise.all([userFixture(), makeLink(world)]);
  await signedInAs(userId, () => joinWithLink({ locale: "en", name, token }));
  const { id } = foundRow(await world.db.query.teamsPeople.findFirst({ where: { userId } }));
  return { id, userId };
};

const readMaybe = async (world: TeamsWorld, id: string) => {
  const waiting = await get(world, { capability: listWaitingPeople });

  return waiting.find((one) => one.id === id)?.maybe.map(({ isSure, name }) => ({ isSure, name }));
};

describe("somebody on the list who comes by the link", () => {
  it.each([
    { isSure: true, listed: "Wesley Santos", name: "wesley santos", typed: "wesley santos" },
    { isSure: false, listed: "Júlia Ferreira", name: "julia fereira", typed: "julia fereira" },
    { isSure: false, listed: "José Carlos Lima", name: "José Lima", typed: "José Lima" },
    // A part of a name is none for a record.
    { isSure: false, listed: "Cida Alves", name: "Cida Alves", typed: "Cida" },
  ])("is one person, $name, once somebody says $typed is $listed", async (given) => {
    const { isSure, listed, name, typed } = given;
    const world = await makeTeamsWorld();
    const listedId = await putOnList(world, listed);
    await putOnList(world, "Roberto Nascimento");
    const { id, userId } = await come(world, typed);
    const before = await world.db.$count(tables.teamsStays);

    await expect(readMaybe(world, id)).resolves.toStrictEqual([{ isSure, name: listed }]);

    await expect(
      get(world, {
        capability: approvePeople,
        sent: { personIds: [id], same: { [id]: listedId } },
      }),
    ).resolves.toStrictEqual({ in: 1, needsPlan: 0 });

    const theirs = await world.db.query.teamsPeople.findMany({
      where: { OR: [{ id: { in: [id, listedId] } }, { userId }] },
      with: { stays: true, works: true },
    });

    expect(theirs).toMatchObject([{ id: listedId, name, stays: [{}], userId }]);
    // What the list's team was given, and what the link's was.
    expect(new Set(theirs[0]?.works.map(({ trainingId }) => trainingId)).size).toBe(2);

    await expect(world.db.$count(tables.teamsStays)).resolves.toBe(before);

    await expect(
      world.db.query.teamsMessages.findFirst({ where: { kind: "approved" } }),
    ).resolves.toMatchObject({ personId: listedId });
  });

  it("stays two when somebody says they are, and nobody is asked again", async () => {
    const world = await makeTeamsWorld();
    await putOnList(world, "Wesley Santos");
    const { id } = await come(world, "Wesley Santos");

    await get(world, {
      capability: approvePeople,
      sent: { personIds: [id], same: { [id]: null } },
    });

    await expect(get(world, { capability: listSamePeople })).resolves.toStrictEqual([]);

    const { total } = await get(world, { capability: listPeople, sent: { search: "Wesley" } });

    expect(total).toBe(2);
  });

  it("is asked about later when whoever let them in said nothing, and joined then", async () => {
    const world = await makeTeamsWorld();
    const listedId = await putOnList(world, "Wesley Santos");
    const { id: personId } = await come(world, "Wesley Santos");
    await get(world, { as: "leo", capability: approvePeople, sent: { personIds: [personId] } });

    await expect(get(world, { capability: listSamePeople })).resolves.toMatchObject([
      { listed: { id: listedId, isSure: true }, person: { id: personId } },
    ]);

    const before = await listDays(world, [listedId, personId], new Date());
    await get(world, { capability: joinPeople, sent: { listedId, personId } });
    const days = await listDays(world, [listedId, personId], new Date());

    expect(before).toHaveLength(days.length * 2);

    await expect(get(world, { capability: listSamePeople })).resolves.toStrictEqual([]);

    await expect(
      ask(world, { capability: joinPeople, sent: { listedId, personId } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("never becomes somebody with more to do there than whoever says so could give", async () => {
    const world = await makeTeamsWorld();
    const { id } = await come(world, "Wesley Santos");
    const groups = [{ add: [] as string[], groupId: world.groupId("Support") }];

    const [runs, owns] = [
      await putOnList(world, "Wesley Santos", { role: "runs" }),
      await putOnList(world, "Wesley Santos", { role: "owns" }),
    ];

    groups[0]?.add.push(runs, owns);
    await get(world, { capability: changeGroupPeople, sent: { groups } });

    const offered = await readMaybe(world, id);

    expect(offered).toStrictEqual([{ isSure: false, name: "Wesley Santos" }]);

    const say = (as: Persona, listedId: string) =>
      ask(world, {
        as,
        capability: approvePeople,
        sent: { personIds: [id], same: { [id]: listedId } },
      });

    const refused = { reason: "answered", status: "refused" };

    await expect(say("leo", runs)).resolves.toStrictEqual(refused);
    await expect(say("maya", owns)).resolves.toStrictEqual(refused);
    await expect(say("maya", runs)).resolves.toMatchObject({ status: "ready" });
  });
});

async function makeBoth({ asked, listed }: { asked: string; listed: string }) {
  goTo("2027-03-20");
  const world = await makeTeamsWorld();
  const [{ id: userId }, link] = await Promise.all([userFixture(), makeLink(world)]);
  await askToJoin(userId, link);

  const steps = [
    { act: () => letIn(world, userId), day: asked },
    { act: () => invite(world, { number: "777", role: "writes" }), day: listed },
  ].toSorted((a, b) => a.day.localeCompare(b.day));

  for (const { act, day } of steps) {
    goTo(day);
    // oxlint-disable-next-line no-await-in-loop -- One day after another.
    await act();
  }

  goTo(toIsoDay(TODAY));

  const mine = foundRow(await world.db.query.teamsPeople.findFirst({ where: { userId } }));

  const invited = foundRow(
    await world.db.query.teamsPeople.findFirst({ where: { number: "777" } }),
  );

  const token = newToken();

  await world.db
    .update(tables.teamsPeople)
    .set({ inviteDigest: digestToken(token) })
    .where(eq(tables.teamsPeople.id, invited.id));

  return { invited, mine, token, userId, world };
}

describe("somebody let in who was on the list too", () => {
  afterEach(() => vi.useRealTimers());

  it.each([
    { asked: "2027-04-05", listed: "2027-04-09" },
    { asked: "2027-04-09", listed: "2027-04-05" },
    { asked: "2027-04-14", listed: "2027-04-14" },
  ])("is one, with each day once: in on $asked, listed on $listed", async (days) => {
    const { invited, mine, token, userId, world } = await makeBoth(days);
    const both = [invited.id, mine.id];
    const before = await listDays(world, both);

    await expect(press(userId, token)).resolves.toStrictEqual(isIn(world));
    await expect(readNoahs(world)).resolves.toStrictEqual(ONE_NOAH);
    await expect(listDays(world, both)).resolves.toStrictEqual([...new Set(before)]);

    // Nothing was on the other one's record, so it's gone and nobody left.
    await expect(
      world.db.query.teamsPeople.findFirst({ where: { id: invited.id } }),
    ).resolves.toBeUndefined();

    const { people } = await get(world, { capability: listWhoLeft });

    expect(people.map(({ name }) => name)).not.toContain("Noah Reyes");

    await expect(
      world.db.query.teamsPeople.findFirst({ where: { id: mine.id } }),
    ).resolves.toMatchObject({ email: invited.email, number: "777" });
  });

  it.each([
    { asked: "2027-03-22", listed: "2027-03-26" },
    { asked: "2027-03-26", listed: "2027-03-22" },
    { asked: "2027-03-26", listed: "2027-04-09" },
    { asked: "2027-04-09", listed: "2027-03-26" },
  ])("leaves a month that's over: in on $asked, listed on $listed", async (days) => {
    const { invited, mine, token, userId, world } = await makeBoth(days);
    const both = [invited.id, mine.id];
    const before = await listDays(world, both);

    // The world's plan began on a 2nd.
    const over = before.filter((day) => day < "2027-04-02");
    const going = new Set(before.filter((day) => day >= "2027-04-02"));

    await press(userId, token);

    await expect(listDays(world, both)).resolves.toStrictEqual([...over, ...going]);

    // A bill of then names both, and nobody on it has a day twice.
    const each = await Promise.all(both.map((id) => listDays(world, [id])));

    expect(each.map((own) => own.length - new Set(own).size)).toStrictEqual([0, 0]);

    await expect(readNoahs(world)).resolves.toStrictEqual(ONE_NOAH);

    const { people } = await get(world, { capability: listWhoLeft });

    expect(people.map(({ name }) => name)).not.toContain("Noah Reyes");
  });

  it("has what was given and set ahead for either", async () => {
    const { invited, mine, token, userId, world } = await makeBoth({
      asked: "2027-04-09",
      listed: "2027-04-05",
    });

    const { maya, nina } = world.people;

    const toNoah = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({ givenById: maya.id, kind: "task", whoeverJoins: false, words: "Get a badge" })
        .returning(),
    );

    await world.db
      .insert(tables.teamsAssignmentTargets)
      .values({ assignmentId: toNoah.id, personId: invited.id });

    await world.db
      .insert(tables.teamsWorks)
      .values({
        assignmentId: toNoah.id,
        dueOn: new Date("2027-05-20"),
        kind: "task",
        personId: invited.id,
      });

    await world.db
      .update(tables.teamsTrainings)
      .set({ keeperId: invited.id })
      .where(eq(tables.teamsTrainings.id, world.refunds.trainingId));

    await world.db
      .update(tables.teamsPeople)
      .set({ buddyId: invited.id })
      .where(eq(tables.teamsPeople.id, nina.id));

    await get(world, {
      capability: changeLastDay,
      sent: { day: "2027-06-30", personId: invited.id },
    });

    await press(userId, token);

    const [work, course, ninaNow, noah] = await Promise.all([
      world.db.query.teamsWorks.findFirst({ where: { assignmentId: toNoah.id } }),
      world.db.query.teamsTrainings.findFirst({ where: { id: world.refunds.trainingId } }),
      world.db.query.teamsPeople.findFirst({ where: { id: nina.id } }),
      world.db.query.teamsPeople.findFirst({ where: { id: mine.id } }),
    ]);

    expect(work).toMatchObject({ dueOn: new Date("2027-05-20"), personId: mine.id });
    expect(course?.keeperId).toBe(mine.id);
    expect(ninaNow?.buddyId).toBe(mine.id);
    expect(noah?.leavesOn).toStrictEqual(new Date("2027-06-30"));
  });

  describe.each(["by hand", "by invitation"] as const)("joined %s after a list", (how) => {
    async function makeListed() {
      const both = await makeBoth({ asked: "2027-04-09", listed: "2027-04-05" });
      const { invited, mine, token, userId, world } = both;
      const { address: company, organizationId } = world;

      const bring = (text: string) =>
        world.as("maya", async () => {
          const read = await readPeopleFrom({ company, list: { fileName: null, text } });
          return read.status === "ready" ? read.data.id : "";
        });

      const add = async (text: string, move = true) => {
        passMinute();
        const listId = await bring(text);
        const sent = { answers: {}, left: [], listId };
        await get(world, { capability: applyPeopleList, sent });

        if (move) {
          await runList(listId);
        }

        return listId;
      };

      const runList = async (listId: string, left = 9): Promise<void> => {
        const { isDone } = await movePeople({ listId, organizationId });
        await (isDone || left === 0 ? null : runList(listId, left - 1));
      };

      const undo = async (listId: string) => {
        passMinute();
        await get(world, { capability: undoPeopleList, sent: { listId } });
        await runList(listId);
      };

      const join = async () => {
        passMinute();

        await (how === "by hand"
          ? get(world, {
              capability: joinPeople,
              sent: { listedId: invited.id, personId: mine.id },
            })
          : press(userId, token));
      };

      const readTheirs = async () => {
        const works = await world.db.query.teamsWorks.findMany({
          where: { doneOn: { isNull: true }, personId: mine.id },
        });

        const { number, place } = foundRow(
          await world.db.query.teamsPeople.findFirst({ where: { id: mine.id } }),
        );

        return {
          courses: new Set(works.map(({ trainingId }) => trainingId)),
          number,
          people: (await readNoahs(world)).people.map(({ groups }) => groups),
          place,
        };
      };

      return { ...both, add, join, readTheirs, runList, undo };
    }

    it.each([
      ["older", "newer"],
      ["newer", "older"],
    ] as const)("stays exactly as they are, whichever list goes first: %s", async (...order) => {
      const { add, invited, join, mine, undo, world } = await makeListed();

      const lists = {
        newer: await add("Name,Team,Manager\nJamie Jacobs,Shops,Noah Reis"),
        older: await add(`Name,Team,Manager\nIvy Stone,Shops,${invited.name}`),
      };

      await join();

      const read = () =>
        world.db.query.teamsPeople.findFirst({
          columns: { email: true, leftOn: true, name: true, number: true, place: true },
          where: { id: mine.id },
          with: { groups: { columns: { groupId: true, leads: true } } },
        });

      const joined = await read();

      expect(joined?.groups.filter(({ leads }) => leads)).toHaveLength(1);

      await undo(lists[order[0]]);

      await expect(read()).resolves.toStrictEqual(joined);

      await undo(lists[order[1]]);

      await expect(read()).resolves.toStrictEqual(joined);
    });

    it.each([
      { leads: false, stays: [], when: "before it was started" },
      { leads: true, stays: ["Noah Reis"], when: "while it was being added" },
      { leads: true, stays: ["Noah Reis"], when: "after it was added" },
    ])("is left out of a list's undo by when they became one: $when", async (expected) => {
      const { add, invited, join, mine, runList, undo, world } = await makeListed();
      const { leads, stays, when } = expected;

      if (when.startsWith("before")) {
        await join();
      }

      // Its last lot is the one that finds out who the manager is.
      const listId = await add(`Name,Team,Manager\nIvy Stone,Support,${invited.email}`, false);
      await movePeople({ listId, organizationId: world.organizationId });

      if (when.startsWith("while")) {
        await join();
      }

      await runList(listId);

      if (when.startsWith("after")) {
        await join();
      }

      const readLead = () =>
        world.db.query.teamsGroupPeople.findFirst({
          columns: { leads: true },
          where: { groupId: world.groupId("Support"), personId: mine.id },
        });

      await expect(readLead()).resolves.toStrictEqual({ leads: true });

      const lists = await get(world, { capability: listPeopleLists });

      expect(lists.find(({ id }) => id === listId)).toMatchObject({ stays });

      await undo(listId);

      await expect(readLead()).resolves.toStrictEqual({ leads });
    });

    it("isn't named by the undo of a list that never touched them", async () => {
      const { add, join, world } = await makeListed();
      const listId = await add("Name,Team\nIvy Stone,Shops");
      await join();

      const lists = await get(world, { capability: listPeopleLists });

      expect(lists.find(({ id }) => id === listId)).toMatchObject({ stays: [] });
    });

    it("is named by the undo of a list from before, which puts back everybody else", async () => {
      const { add, join, readTheirs, runList, world } = await makeListed();
      const { nina } = world.people;

      await world.db
        .update(tables.teamsPeople)
        .set({ number: "1001" })
        .where(eq(tables.teamsPeople.id, nina.id));

      const text = "Name,Employee number,Team\nNoah Reyes,777,Shops\nNina Park,1001,Shops";
      const listId = await add(text);
      await join();
      const theirs = await readTheirs();
      const lists = await get(world, { capability: listPeopleLists });

      expect(lists.find(({ id }) => id === listId)).toMatchObject({ stays: ["Noah Reis"] });

      await expect(
        get(world, { capability: undoPeopleList, sent: { listId } }),
      ).resolves.toMatchObject({ stays: ["Noah Reis"] });

      await runList(listId);

      await expect(readTheirs()).resolves.toStrictEqual(theirs);

      await expect(
        world.db.query.teamsGroupPeople.findMany({
          columns: { groupId: true },
          where: { personId: nina.id },
        }),
      ).resolves.toStrictEqual([{ groupId: world.groupId("Support") }]);
    });

    it("doesn't stop a list that's still being added, and isn't in its undo either", async () => {
      const { add, join, readTheirs, runList, undo } = await makeListed();
      const listId = await add("Name,Employee number,Team\nNoah Reyes,777,Shops", false);
      await join();
      const theirs = await readTheirs();
      await runList(listId);

      await expect(readTheirs()).resolves.toStrictEqual(theirs);

      await undo(listId);

      await expect(readTheirs()).resolves.toStrictEqual(theirs);
    });
  });

  it("goes on owning the company when the invitation was for somebody who learns", async () => {
    const world = await makeTeamsWorld();
    const { token } = await invite(world);
    const { id, userId } = world.people.victor;

    await expect(press(userId, token)).resolves.toStrictEqual(isIn(world));

    await expect(world.db.query.teamsPeople.findFirst({ where: { id } })).resolves.toMatchObject({
      leftOn: null,
      role: "owns",
    });
  });
});
