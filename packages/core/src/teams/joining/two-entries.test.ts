import { randomUUID } from "node:crypto";
import { type TeamsPerson, asc, db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { addDays, toIsoDay } from "@zoonk/utils/calendar-day";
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
import { addPeopleFromList, readPeopleFrom, undoPeopleFromList } from "./import-people";
import { acceptInvitation, readInvitation } from "./invitation";
import { listJoinLinks, makeJoinLink } from "./join-links";
import { movePeople } from "./move-people";
import { digestToken, newToken } from "./tokens";
import { undoPeopleList } from "./undo-people-list";

const TODAY = new Date("2027-04-14");

const goTo = (day: string) =>
  vi.useFakeTimers({ now: new Date(`${day}T15:00:00Z`), toFake: ["Date"] });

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
  signedInAs(userId, () => joinWithLink({ locale: "en", name: "Noah", token }));

const press = (userId: string, token: string) =>
  signedInAs(userId, () => acceptInvitation(token, "en"));

const isIn = ({ address }: TeamsWorld) => ({ address, status: "in" });
const waits = ({ organizationId }: TeamsWorld) => ({ companyId: organizationId, status: "waits" });

async function readNoahs(world: TeamsWorld) {
  const { people } = await get(world, { capability: listPeople, sent: { search: "Noah Reyes" } });
  const waiting = await get(world, { capability: listWaitingPeople });

  return {
    asks: waiting.filter(({ name }) => name === "Noah").length,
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
    { isSure: true, listed: "Wesley Santos", typed: "wesley santos" },
    { isSure: false, listed: "Júlia Ferreira", typed: "julia fereira" },
    { isSure: false, listed: "José Carlos Lima", typed: "José Lima" },
    { isSure: false, listed: "Cida Alves", typed: "Cida" },
  ])("is one person once somebody says $typed is $listed", async ({ isSure, listed, typed }) => {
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

    expect(theirs).toMatchObject([{ id: listedId, name: listed, stays: [{}], userId }]);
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
        await get(world, { capability: undoPeopleList, sent: { listId } });
        await runList(listId);
      };

      const join = (listedId = invited.id) =>
        how === "by hand"
          ? get(world, { capability: joinPeople, sent: { listedId, personId: mine.id } })
          : press(userId, token);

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

    it("goes back to the teams and facts either had before it", async () => {
      const { add, join, readTheirs, undo, world } = await makeListed();
      const listId = await add("Name,Employee number,Team,Office\nNoah Reyes,777,Shops,Albany");

      await join();

      await expect(readTheirs()).resolves.toMatchObject({
        people: [["Shops", "Support"]],
        place: "Albany",
      });

      await undo(listId);

      const { courses, ...theirs } = await readTheirs();

      expect(theirs).toStrictEqual({
        number: "777",
        people: [["Support", "Warehouse"]],
        place: null,
      });

      expect(courses).toContain(world.lifting.trainingId);
      expect(courses).toContain(world.refunds.trainingId);
    });

    it("stays in a team they were in on their own", async () => {
      const { add, join, mine, readTheirs, undo, world } = await makeListed();

      const shops = foundRow(
        await world.db.insert(tables.teamsGroups).values({ name: "Shops" }).returning(),
      );

      await get(world, {
        capability: changeGroupPeople,
        sent: { groups: [{ add: [mine.id], groupId: shops.id }] },
      });

      const listId = await add("Name,Employee number,Team\nNoah Reyes,777,Shops");
      await join();
      await undo(listId);

      await expect(readTheirs()).resolves.toMatchObject({
        people: [["Shops", "Support", "Warehouse"]],
      });
    });

    it("stops leading a team of their own that a list had the other entry lead", async () => {
      const { add, invited, join, mine, undo, world } = await makeListed();
      const groupId = world.groupId("Support");

      // Named as the lead of the team they came to by themselves.
      const listId = await add(`Name,Team,Manager\nIvy Stone,Support,${invited.name}`);
      await join();

      const read = () =>
        world.db.query.teamsGroupPeople.findFirst({ where: { groupId, personId: mine.id } });

      await expect(read()).resolves.toMatchObject({ leads: true });

      await undo(listId);

      await expect(read()).resolves.toMatchObject({ leads: false });
    });

    it("stops leading with the list that said so, in a team another list gave them too", async () => {
      const { add, invited, join, mine, undo, world } = await makeListed();

      await world.db
        .update(tables.teamsPeople)
        .set({ number: "555" })
        .where(eq(tables.teamsPeople.id, mine.id));

      const leads = await add(`Name,Team,Manager\nIvy Stone,Shops,${invited.name}`);
      await add("Name,Employee number,Team\nNoah,555,Shops");
      await join();
      await undo(leads);

      const shops = foundRow(
        await world.db.query.teamsGroups.findFirst({ where: { name: "Shops" } }),
      );

      await expect(
        world.db.query.teamsGroupPeople.findFirst({
          where: { groupId: shops.id, personId: mine.id },
        }),
      ).resolves.toMatchObject({ leads: false });
    });

    it("leaves a team that a list gave each entry once both lists are undone", async () => {
      const { add, join, mine, readTheirs, undo, world } = await makeListed();

      await world.db
        .update(tables.teamsPeople)
        .set({ number: "555" })
        .where(eq(tables.teamsPeople.id, mine.id));

      const first = await add("Name,Employee number,Team\nNoah Reyes,777,Shops");
      const second = await add("Name,Employee number,Team\nNoah,555,Shops");
      await join();
      await undo(first);

      await expect(readTheirs()).resolves.toMatchObject({ people: [["Shops", "Warehouse"]] });

      await undo(second);

      await expect(readTheirs()).resolves.toMatchObject({ people: [["Support", "Warehouse"]] });
    });

    it("never gets an email the other entry had before a list", async () => {
      const { add, join, mine, undo, world } = await makeListed();
      const listId = await add("Name,Employee number,Email\nNoah Reyes,777,new@finch.example");

      await join();
      await undo(listId);

      await expect(
        world.db.query.teamsPeople.findFirst({ where: { id: mine.id } }),
      ).resolves.toMatchObject({ email: null, leftOn: null });
    });

    it("gets what a list that's still being added says of the entry that went", async () => {
      const { add, join, readTheirs, runList, undo } = await makeListed();
      const listId = await add("Name,Employee number,Team\nNoah Reyes,777,Shops", false);
      await join();
      await runList(listId);

      await expect(readTheirs()).resolves.toMatchObject({
        people: [["Shops", "Support", "Warehouse"]],
      });

      await undo(listId);

      await expect(readTheirs()).resolves.toMatchObject({ people: [["Support", "Warehouse"]] });
    });
  });

  it("goes back to the day either entry had when one list wrote the same in both", async () => {
    const { invited, mine, world } = await makeBoth({ asked: "2027-04-09", listed: "2027-04-05" });
    const { address: company, organizationId } = world;

    const setPerson = (id: string, attrs: Partial<TeamsPerson>) =>
      world.db.update(tables.teamsPeople).set(attrs).where(eq(tables.teamsPeople.id, id));

    await setPerson(mine.id, { number: "555", place: null });
    await setPerson(invited.id, { place: "Troy" });

    const text = "Name,Employee number,Office\nNoah,555,Albany\nNoah Reyes,777,Albany";

    const listId = await world.as("maya", async () => {
      const read = await readPeopleFrom({ company, list: { fileName: null, text } });
      const id = read.status === "ready" ? read.data.id : "";
      await addPeopleFromList({ answers: {}, company, left: [], listId: id });
      return id;
    });

    await get(world, { capability: joinPeople, sent: { listedId: invited.id, personId: mine.id } });

    await world.as("maya", () => undoPeopleFromList({ company, listId }));
    await movePeople({ listId, organizationId });

    await expect(
      world.db.query.teamsPeople.findFirst({ where: { id: mine.id } }),
    ).resolves.toMatchObject({ number: "555", place: "Troy" });
  });

  it("stays as they came when the list that named them is undone", async () => {
    const { mine, world } = await makeBoth({ asked: "2027-04-09", listed: "2027-04-05" });
    const { address: company, organizationId } = world;

    const listId = await world.as("maya", async () => {
      const text = "Name,Employee number,Team\nNoah Webb,888,Warehouse";
      const read = await readPeopleFrom({ company, list: { fileName: null, text } });
      const id = read.status === "ready" ? read.data.id : "";
      await addPeopleFromList({ answers: {}, company, left: [], listId: id });
      return id;
    });

    const { id: listedId } = foundRow(
      await world.db.query.teamsPeople.findFirst({ where: { number: "888" } }),
    );

    await get(world, { capability: joinPeople, sent: { listedId, personId: mine.id } });
    await world.as("maya", () => undoPeopleFromList({ company, listId }));
    await movePeople({ listId, organizationId });

    await expect(
      world.db.query.teamsPeople.findFirst({
        where: { id: mine.id },
        with: { groups: { columns: { groupId: true } } },
      }),
    ).resolves.toMatchObject({
      groups: [{ groupId: world.groupId("Support") }],
      leftOn: null,
      name: "Noah Webb",
      number: null,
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
