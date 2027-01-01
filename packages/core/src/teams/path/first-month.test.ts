import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type z } from "zod";
import { anEmail } from "../_test-utils/an-email";
import { ask, get } from "../_test-utils/ask-teams";
import { letThemKnow, sendMessage } from "../_test-utils/send-message";
import { signedInAs } from "../_test-utils/sign-in";
import { type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { type OwnCapability } from "../access/define-teams-capability";
import { runOwnCapability } from "../access/run-own-capability";
import { changeTheirDay } from "../giving/change-day";
import { changeGroupPeople } from "../people/change-group-people";
import { letWaitingIn } from "../people/let-waiting-in";
import { sayAway } from "../people/say-away";
import { seePerson } from "../results/see-person";
import { bringBackWhoIsDue, oweReminders, renew } from "../today/company-day";
import { tickWork } from "../today/do-it";
import { seeToday } from "../today/see-today";
import { startWork } from "../work/finish-work";
import { changeBuddy } from "./change-buddy";
import { changePath } from "./change-path";
import { answerForNewPerson, answerForWhoTheyLead, seeNewPeopleToMe } from "./for-new-people";
import { givePath, stopPath } from "./give-path";
import { makePath } from "./make-path";
import { oweNewPeopleNotes, prepareFirstDays } from "./month-messages";
import { type PathThing } from "./path-contract";
import { seeFirstMonth } from "./see-first-month";
import { seePath } from "./see-paths";

const YORK = "us-harassment-new-york";
const DAWN = "T08:12:00Z";
const NINE_THIRTY = "T13:30:00Z";

function setDay(day: string, time = NINE_THIRTY): Date {
  const now = new Date(`${day}${time}`);
  vi.setSystemTime(now);
  return now;
}

const toIso = (day: Date | null) => day?.toISOString().slice(0, "2026-01-15".length) ?? null;

type Month = z.output<typeof seeToday.output>["month"];

/** What they have left of it by a day, without what only their lead says. */
const listLeftBy = (month: Month, day: string) =>
  (month?.items ?? []).flatMap(({ doneOn, dueOn, kind, title }) =>
    !doneOn && kind !== "say" && dueOn && dueOn <= new Date(day) ? [title] : [],
  );

type Row = { at?: string; day: number; who?: unknown };

const todo = (words: string, { at, day, who = null }: Row) => ({
  at: at ?? null,
  day,
  kind: "do",
  who,
  words,
});

const learn = (trainingId: string, day: number) => ({ at: null, day, kind: "learn", trainingId });

const LEAD = { kind: "lead" } as const;
const BUDDY = { kind: "buddy" } as const;

async function addCourse(world: TeamsWorld, title = "How we answer customers"): Promise<string> {
  const { id: trainingId } = foundRow(
    await world.db.insert(tables.teamsTrainings).values({ state: "ready", title }).returning(),
  );

  await world.db
    .insert(tables.teamsEditions)
    .values({ courseId: world.refunds.courseId, language: "en", readyAt: new Date(), trainingId });

  return trainingId;
}

async function makeMonth(world: TeamsWorld, title: string, things: unknown[]): Promise<string> {
  const { pathId } = await get(world, {
    as: "writer",
    capability: makePath,
    sent: { from: { kind: "rows", things, title } },
  });

  return pathId;
}

const giveTo = (world: TeamsWorld, pathId: string, group: "Support" | "Warehouse") =>
  get(world, {
    capability: givePath,
    sent: { pathId, to: { groupIds: [world.groupId(group)], kind: "groups" } },
  });

async function hire(
  world: TeamsWorld,
  {
    firstDay,
    group = "Support",
    name,
  }: { firstDay: string; group?: "Support" | "Warehouse"; name: string },
) {
  const user = await userFixture({ name });

  const person = foundRow(
    await world.db
      .insert(tables.teamsPeople)
      .values({
        approvedAt: new Date(),
        email: user.email,
        firstDay: new Date(firstDay),
        name,
        userId: user.id,
      })
      .returning(),
  );

  await world.db
    .insert(tables.teamsGroupPeople)
    .values({ groupId: world.groupId(group), joinedOn: new Date(), personId: person.id });

  const as = async (capability: OwnCapability, sent: object = {}) => {
    const outcome = await signedInAs(user.id, () =>
      runOwnCapability({ capability, company: world.address, sent }),
    );

    if (outcome.status !== "ready") {
      throw new Error(`${capability.name} answered ${JSON.stringify(outcome)}`);
    }

    return outcome.data;
  };

  return {
    id: person.id,
    tick: async (title: string) => {
      const work = await workOf(world, { personId: person.id, title });
      return as(tickWork, { workId: work.id });
    },
    today: async () => seeToday.output.parse(await as(seeToday)),
  };
}

function workOf(world: TeamsWorld, { personId, title }: { personId: string; title: string }) {
  return world.db.query.teamsWorks
    .findFirst({
      where: {
        OR: [{ assignment: { words: title } }, { training: { title } }, { situation: { title } }],
        doneOn: { isNull: true },
        personId,
      },
    })
    .then(foundRow);
}

const listDays = async (world: TeamsWorld, personId: string) => {
  const { items } = await get(world, { capability: seeFirstMonth, sent: { personId } });
  return items.map(({ dueOn, title }) => [title, toIso(dueOn)]);
};

describe("somebody's first month", () => {
  beforeEach(() => vi.useFakeTimers({ now: new Date("2026-05-25T14:00:00Z"), toFake: ["Date"] }));

  it("runs by itself for somebody who starts on a Wednesday, is ill on Friday and changes teams a week later", async () => {
    const world = await makeTeamsWorld();
    const { organizationId, people } = world;
    const trainingId = await addCourse(world);

    const support = await makeMonth(world, "First month in Support", [
      todo("Laptop, headset, badge", {
        day: 0,
        who: { kind: "person", personId: people.elena.id },
      }),
      todo("Get your headset", { at: "09:30", day: 1 }),
      { at: "10:00", day: 1, kind: "learn", trainingId },
      { at: "11:00", day: 1, kind: "meet", who: BUDDY, words: "Coffee together" },
      todo("Write two notes", { day: 2 }),
      todo("Listen to three calls", { day: 3, who: BUDDY }),
      { day: 4, kind: "practice", situationId: world.practice.situationId },
      { day: 5, kind: "meet", who: LEAD, words: "Talk about the week" },
      { day: 6, kind: "say", who: LEAD, words: "Ready for calls?" },
    ]);

    const warehouse = await makeMonth(world, "First month in the Warehouse", [
      todo("Walk every aisle", { day: 1 }),
      todo("Pick five orders", { day: 2 }),
    ]);

    await giveTo(world, support, "Support");
    await giveTo(world, warehouse, "Warehouse");

    const theo = await hire(world, { firstDay: "2026-06-03", name: "Theo Lang" });

    const ahead = { now: setDay("2026-05-26", DAWN), organizationId };
    await prepareFirstDays(ahead);
    await oweNewPeopleNotes(ahead);

    const [note] = await world.db.query.teamsMessages.findMany({ where: { kind: "newPeople" } });
    const atNine = setDay("2026-05-26");

    await expect(sendMessage({ id: note?.id ?? "", now: atNine })).resolves.toMatchObject({
      facts: { items: [{ name: "Theo Lang", title: "Laptop, headset, badge" }] },
    });

    expect(note?.personId).toBe(people.elena.id);

    const { rows } = await get(world, { as: "elena", capability: seeNewPeopleToMe });

    expect(rows).toMatchObject([{ isBefore: true, leads: false, personName: "Theo Lang" }]);

    await get(world, {
      as: "elena",
      capability: answerForNewPerson,
      sent: { answer: "yes", workId: rows[0]?.workId },
    });

    await expect(get(world, { as: "elena", capability: seeNewPeopleToMe })).resolves.toMatchObject({
      rows: [],
    });

    setDay("2026-06-03");
    await letWaitingIn(organizationId);

    await get(world, {
      as: "leo",
      capability: changeBuddy,
      sent: { buddy: { id: people.nina.id, until: "2026-07-01" }, personId: theo.id },
    });

    const wednesday = await theo.today();

    expect(wednesday.month).toMatchObject({
      isFirstDay: true,
      items: [
        { at: "09:30", title: "Get your headset", who: null },
        { at: "10:00", title: "How we answer customers" },
        { at: "11:00", title: "Coffee together", who: { as: "buddy", name: "Nina Park" } },
        { title: "Write two notes" },
        { title: "Listen to three calls" },
        { title: "The sofa arrived torn" },
        { title: "Talk about the week" },
        { title: "Ready for calls?" },
      ],
    });

    expect(wednesday.month?.open.map(({ title }) => title)).toStrictEqual([
      "How we answer customers",
      "The sofa arrived torn",
    ]);

    expect(wednesday.open.map(({ title }) => title)).toStrictEqual(["Refunds after 30 days"]);

    await theo.tick("Get your headset");
    const { rows: ninas } = await get(world, { as: "nina", capability: seeNewPeopleToMe });

    expect(ninas).toMatchObject([{ kind: "meet", title: "Coffee together" }]);

    await get(world, {
      as: "nina",
      capability: answerForNewPerson,
      sent: { answer: "yes", workId: ninas[0]?.workId },
    });

    setDay("2026-06-04");
    const thursday = await theo.today();

    expect(listLeftBy(thursday.month, "2026-06-04")).toStrictEqual([
      "How we answer customers",
      "Write two notes",
    ]);

    expect(thursday.month?.isFirstDay).toBe(false);

    await theo.tick("Write two notes");

    setDay("2026-06-05");

    await get(world, {
      as: "leo",
      capability: sayAway,
      sent: { away: { from: "2026-06-05", until: "2026-06-08" }, personId: theo.id },
    });

    await bringBackWhoIsDue({ now: setDay("2026-06-08", DAWN), organizationId });
    setDay("2026-06-08");
    const monday = await theo.today();

    expect(listLeftBy(monday.month, "2026-06-08")).toStrictEqual([
      "How we answer customers",
      "Listen to three calls",
    ]);

    await expect(listDays(world, theo.id)).resolves.toStrictEqual([
      ["Laptop, headset, badge", "2026-06-02"],
      ["Get your headset", "2026-06-03"],
      ["Coffee together", "2026-06-03"],
      ["Write two notes", "2026-06-04"],
      // Not finished, so it comes after everything that is.
      ["How we answer customers", "2026-06-03"],
      ["Listen to three calls", "2026-06-08"],
      ["The sofa arrived torn", "2026-06-09"],
      ["Talk about the week", "2026-06-10"],
      ["Ready for calls?", "2026-06-11"],
    ]);

    const course = await workOf(world, { personId: theo.id, title: "How we answer customers" });

    await db.transaction((tx) =>
      startWork(tx, {
        language: "en",
        now: new Date(),
        organizationId,
        plannedMinutes: 20,
        workId: course.id,
      }),
    );

    setDay("2026-06-10");

    await get(world, {
      capability: changeGroupPeople,
      sent: {
        groups: [
          { groupId: world.groupId("Support"), remove: [theo.id] },
          { add: [theo.id], groupId: world.groupId("Warehouse") },
        ],
      },
    });

    const moved = await theo.today();

    expect(listLeftBy(moved.month, "2026-06-10")).toStrictEqual(["Walk every aisle"]);
    expect(moved.month?.isFirstDay).toBe(false);
    expect(moved.open.map(({ title }) => title)).toContain("How we answer customers");
    expect(moved.open.map(({ title }) => title)).not.toContain("Refunds after 30 days");

    await expect(listDays(world, theo.id)).resolves.toStrictEqual([
      ["Walk every aisle", "2026-06-10"],
      ["Pick five orders", "2026-06-11"],
    ]);

    await expect(get(world, { as: "leo", capability: seeNewPeopleToMe })).resolves.toMatchObject({
      rows: [],
    });
  });

  it("asks whether they're ready only after the practice and the talk, and again a week after a no, even one that arrives twice", async () => {
    const world = await makeTeamsWorld();

    const pathId = await makeMonth(world, "First month", [
      { day: 1, kind: "practice", situationId: world.practice.situationId },
      { day: 1, kind: "meet", who: LEAD, words: "Talk about the week" },
      { day: 1, kind: "say", who: LEAD, words: "Ready for calls?" },
    ]);

    await giveTo(world, pathId, "Support");
    const theo = await hire(world, { firstDay: "2026-06-03", name: "Theo Lang" });
    setDay("2026-06-03");
    await letWaitingIn(world.organizationId);

    const forLeo = async () => {
      const { rows } = await get(world, { as: "leo", capability: seeNewPeopleToMe });
      return rows.map(({ title }) => title);
    };

    const answer = async (title: string, said: "notYet" | "yes") => {
      const { id: workId } = await workOf(world, { personId: theo.id, title });
      const sent = { answer: said, workId };
      const send = () => get(world, { as: "leo", capability: answerForNewPerson, sent });
      const heard = await send();

      await expect(send()).resolves.toStrictEqual(heard);

      return heard;
    };

    await expect(forLeo()).resolves.toStrictEqual(["Talk about the week"]);

    const { month } = await theo.today();

    expect(listLeftBy(month, new Date().toISOString())).toStrictEqual([
      "The sofa arrived torn",
      "Talk about the week",
    ]);

    await answer("Talk about the week", "yes");

    await expect(forLeo()).resolves.toStrictEqual([]);

    await world.db
      .update(tables.teamsWorks)
      .set({ doneOn: new Date("2026-06-03"), practicedOn: new Date("2026-06-03") })
      .where(matching.teamsWorks({ kind: "situation", personId: theo.id }));

    await expect(forLeo()).resolves.toStrictEqual(["Ready for calls?"]);
    await expect(answer("Ready for calls?", "notYet")).resolves.toStrictEqual({ isDone: false });
    await expect(forLeo()).resolves.toStrictEqual([]);

    setDay("2026-06-10");

    await expect(forLeo()).resolves.toStrictEqual(["Ready for calls?"]);

    const { id: workId } = await workOf(world, { personId: theo.id, title: "Ready for calls?" });
    const sent = { answer: "notYet", workId };
    const forTheLead = () => get(world, { capability: answerForWhoTheyLead, sent });
    await Promise.all([forTheLead(), forTheLead()]);

    await expect(
      world.db.$count(
        tables.teamsHistories,
        eq(tables.teamsHistories.what, "answerForWhoTheyLead"),
      ),
    ).resolves.toBe(1);

    setDay("2026-06-17");

    await expect(forLeo()).resolves.toStrictEqual(["Ready for calls?"]);
    await expect(answer("Ready for calls?", "yes")).resolves.toStrictEqual({ isDone: true });
  });

  it("changes what isn't started for whoever is in it, and for nobody else", async () => {
    const world = await makeTeamsWorld();

    const pathId = await makeMonth(world, "First month", [
      todo("Day one", { day: 1 }),
      todo("Day five", { day: 5 }),
      todo("Day ten", { day: 10 }),
    ]);

    await giveTo(world, pathId, "Support");
    const early = await hire(world, { firstDay: "2026-06-01", name: "Ana Lima" });
    const late = await hire(world, { firstDay: "2026-06-08", name: "Bruno Reis" });
    setDay("2026-06-01");
    await letWaitingIn(world.organizationId);
    await early.tick("Day one");
    setDay("2026-06-08");
    await letWaitingIn(world.organizationId);

    const { rows } = await get(world, { capability: seePath, sent: { pathId } });

    const rowOf = (words: string) =>
      rows.find(({ thing }) => "words" in thing && thing.words === words)?.id;

    const change = (sent: object) =>
      get(world, { as: "writer", capability: changePath, sent: { change: sent, pathId } });

    await change({ kind: "row", rowId: rowOf("Day ten"), thing: todo("Day eight", { day: 8 }) });
    await change({ kind: "row", thing: todo("Day two", { day: 2 }) });
    await change({ kind: "takeOut", rowId: rowOf("Day five") });

    // Ana is on her sixth day, so nobody goes back to give her the second one.
    await expect(listDays(world, early.id)).resolves.toStrictEqual([
      ["Day one", "2026-06-01"],
      ["Day eight", "2026-06-10"],
    ]);

    await expect(listDays(world, late.id)).resolves.toStrictEqual([
      ["Day one", "2026-06-08"],
      ["Day two", "2026-06-09"],
      ["Day eight", "2026-06-17"],
    ]);

    // The last thing Ana had left becomes something else, and she's still in her first month.
    await change({
      kind: "row",
      rowId: rowOf("Day ten"),
      thing: { at: null, day: 8, kind: "meet", who: LEAD, words: "Talk about the week" },
    });

    await expect(listDays(world, early.id)).resolves.toStrictEqual([
      ["Day one", "2026-06-01"],
      ["Talk about the week", "2026-06-10"],
    ]);

    const veterans = await world.db.$count(
      tables.teamsWorks,
      matching.teamsWorks({ assignment: { pathId }, personId: { notIn: [early.id, late.id] } }),
    );

    expect(veterans).toBe(0);
  });

  it("moves a course whose document changed to another day, and takes no other one like it", async () => {
    const world = await makeTeamsWorld();
    const [held, other] = [await addCourse(world), await addCourse(world, "Safe lifting")];

    const pathId = await makeMonth(world, "First month", [learn(held, 1)]);

    await world.db
      .insert(tables.teamsPoints)
      .values(
        [held, other].map((trainingId) => ({
          key: trainingId,
          state: "open",
          textHash: "changed",
          trainingId,
          words: "Write back the same day.",
        })),
      );

    const { rows } = await get(world, { capability: seePath, sent: { pathId } });
    const [row] = rows;

    const change = (thing: object) => ({
      as: "writer" as const,
      capability: changePath,
      sent: { change: { kind: "row", rowId: row?.id, thing }, pathId },
    });

    await expect(ask(world, change(learn(held, 3)))).resolves.toMatchObject({ status: "ready" });

    await expect(ask(world, change(learn(other, 3)))).resolves.toMatchObject({
      reason: "openPoints",
      status: "refused",
    });
  });

  it.each([
    { name: "everybody", to: () => ({ kind: "everyone" }) },
    {
      name: "two teams",
      to: ({ groupId }: TeamsWorld) => ({
        groupIds: [groupId("Support"), groupId("Warehouse")],
        kind: "groups",
      }),
    },
  ])("given to one team and then to $name, reaches each new person once", async ({ to }) => {
    const world = await makeTeamsWorld();
    const pathId = await makeMonth(world, "First month", [todo("Day one", { day: 1 })]);
    await giveTo(world, pathId, "Support");
    const sent = { pathId, to: to(world) };
    await get(world, { capability: givePath, sent });

    await expect(ask(world, { capability: givePath, sent })).resolves.toStrictEqual({
      reason: "givenAlready",
      status: "refused",
    });

    const firstDay = "2026-06-01";
    const ana = await hire(world, { firstDay, name: "Ana Lima" });
    const bruno = await hire(world, { firstDay, group: "Warehouse", name: "Bruno Reis" });
    setDay(firstDay);
    await letWaitingIn(world.organizationId);

    await expect(listDays(world, ana.id)).resolves.toStrictEqual([["Day one", firstDay]]);
    await expect(listDays(world, bruno.id)).resolves.toStrictEqual([["Day one", firstDay]]);
  });

  it("goes on for whoever is in it once nobody new gets it", async () => {
    const world = await makeTeamsWorld();

    const pathId = await makeMonth(world, "First month", [
      todo("Day one", { day: 1 }),
      todo("Day ten", { day: 10 }),
    ]);

    await giveTo(world, pathId, "Support");
    const again = { groupIds: [world.groupId("Support")], kind: "groups" };

    await expect(
      ask(world, { capability: givePath, sent: { pathId, to: again } }),
    ).resolves.toStrictEqual({ reason: "givenAlready", status: "refused" });

    const ana = await hire(world, { firstDay: "2026-06-01", name: "Ana Lima" });
    const bruno = await hire(world, { firstDay: "2026-06-03", name: "Bruno Reis" });
    setDay("2026-06-01");
    await letWaitingIn(world.organizationId);

    await get(world, {
      capability: stopPath,
      sent: { from: { groupId: world.groupId("Support"), kind: "group" }, pathId },
    });

    setDay("2026-06-03");
    await letWaitingIn(world.organizationId);

    await expect(listDays(world, ana.id)).resolves.toHaveLength(2);

    await expect(
      ask(world, { capability: seeFirstMonth, sent: { personId: bruno.id } }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("starts for one person on the day somebody says, and goes when it's taken back", async () => {
    const world = await makeTeamsWorld();
    const { nina } = world.people;

    const pathId = await makeMonth(world, "Your first month as a lead", [
      todo("Day one", { day: 1 }),
      todo("Day two", { day: 2 }),
    ]);

    await get(world, {
      as: "leo",
      capability: givePath,
      sent: { pathId, to: { day: "2026-06-05", kind: "person", personId: nina.id } },
    });

    await expect(listDays(world, nina.id)).resolves.toStrictEqual([
      ["Day one", "2026-06-05"],
      ["Day two", "2026-06-08"],
    ]);

    const messages = await world.db.query.teamsMessages.findMany({ where: { personId: nina.id } });

    expect(messages).toHaveLength(1);

    await expect(
      sendMessage({ id: messages[0]?.id ?? "", now: messages[0]?.notBefore ?? new Date() }),
    ).resolves.toMatchObject({
      facts: { month: { by: "Leo Martins", startsOn: new Date("2026-06-05") }, things: [] },
      kind: "given",
    });

    // Its page shows one more thing to do in it, and nobody writes about that.
    const change = { kind: "row", thing: todo("Day three", { day: 3 }) };
    await get(world, { as: "writer", capability: changePath, sent: { change, pathId } });

    await expect(listDays(world, nina.id)).resolves.toHaveLength(3);

    await expect(
      world.db.$count(tables.teamsMessages, matching.teamsMessages({ personId: nina.id })),
    ).resolves.toBe(1);

    await get(world, {
      as: "leo",
      capability: stopPath,
      sent: { from: { kind: "person", personId: nina.id }, pathId },
    });

    await expect(
      world.db.$count(tables.teamsWorks, matching.teamsWorks({ assignment: { pathId } })),
    ).resolves.toBe(0);
  });

  it("asks for a law's course again a year later, like any other, and starts no month again", async () => {
    const world = await makeTeamsWorld();
    const { db: client, organizationId } = world;
    const trainingId = await addCourse(world, "Harassment at work");

    await client
      .update(tables.teamsTrainings)
      .set({ cardId: YORK })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const pathId = await makeMonth(world, "First month in Support", [
      todo("Get your headset", { day: 1 }),
      learn(trainingId, 2),
    ]);

    await giveTo(world, pathId, "Support");
    const theo = await hire(world, { firstDay: "2026-06-03", name: "Theo Lang" });
    setDay("2026-06-03");
    await letWaitingIn(organizationId);
    await theo.tick("Get your headset");

    setDay("2026-06-04");
    const course = await workOf(world, { personId: theo.id, title: "Harassment at work" });

    const changeDay = (workId: string, day: string) =>
      ask(world, { as: "leo", capability: changeTheirDay, sent: { day, workId } });

    await expect(changeDay(course.id, "2026-06-10")).resolves.toStrictEqual({
      reason: "partOfMonth",
      status: "refused",
    });

    await client
      .update(tables.teamsWorks)
      .set({ doneOn: new Date("2026-06-04"), startedOn: new Date("2026-06-04") })
      .where(eq(tables.teamsWorks.id, course.id));

    const now = setDay("2027-05-07", DAWN);
    await renew({ now, organizationId, personIds: [theo.id] });

    const again = await client.query.teamsWorks.findMany({
      where: { doneOn: { isNull: true }, personId: theo.id, trainingId },
    });

    expect(again).toMatchObject([{ dueOn: new Date("2027-06-04"), round: 2 }]);

    const { works } = await get(world, {
      as: "leo",
      capability: seePerson,
      sent: { personId: theo.id },
    });

    const theirs = works.filter(({ title }) => title === "Harassment at work");

    expect(
      theirs.map(({ by, canTakeBack, dueOn }) => [toIso(dueOn), by, canTakeBack]),
    ).toStrictEqual([
      ["2027-06-04", "team", false],
      ["2026-06-04", "firstMonth", false],
    ]);

    await expect(changeDay(again[0]?.id ?? "", "2027-06-04")).resolves.toMatchObject({
      status: "ready",
    });

    const { month, open } = await theo.today();

    expect(month).toBeNull();
    expect(open.map(({ title }) => title)).toContain("Harassment at work");

    await expect(get(world, { capability: seePath, sent: { pathId } })).resolves.toMatchObject({
      people: 0,
    });

    // Two days before it's due they hear of it, which nothing in a month does.
    await letThemKnow(world);
    await oweReminders({ now: setDay("2027-06-02", DAWN), organizationId });

    const reminder = await client.query.teamsMessages.findFirst({
      where: { kind: "dueSoon", personId: theo.id },
    });

    await expect(
      sendMessage({ id: reminder?.id ?? "", now: setDay("2027-06-02") }),
    ).resolves.toMatchObject({ facts: { titles: ["Harassment at work"] } });
  });

  it("gives two hundred people who join on one day the same month, each once", async () => {
    const world = await makeTeamsWorld();
    const { organizationId } = world;
    const size = 200;

    const things: Partial<PathThing>[] = [
      { day: 0, kind: "meet", who: LEAD, words: "Say hello" },
      ...Array.from({ length: 10 }, (_, index) => ({
        day: index + 1,
        kind: "do" as const,
        who: null,
        words: `Day ${index + 1}`,
      })),
    ];

    const pathId = await makeMonth(world, "First month", things);
    await get(world, { capability: givePath, sent: { pathId, to: { kind: "everyone" } } });

    const people = await world.db
      .insert(tables.teamsPeople)
      .values(
        Array.from({ length: size }, (_, index) => ({
          approvedAt: new Date(),
          email: anEmail(),
          firstDay: new Date("2026-06-03"),
          name: `Person ${index}`,
        })),
      )
      .returning();

    if (people.length > 0) {
      await world.db
        .insert(tables.teamsGroupPeople)
        .values(
          people.map(({ id }) => ({
            groupId: world.groupId("Support"),
            joinedOn: new Date("2026-05-25"),
            personId: id,
          })),
        );
    }

    const now = setDay("2026-06-03", DAWN);
    await Promise.all([letWaitingIn(organizationId), letWaitingIn(organizationId)]);
    await oweNewPeopleNotes({ now, organizationId });

    const works = await world.db.query.teamsWorks.findMany({ where: { assignment: { pathId } } });

    expect(works).toHaveLength(size * things.length);
    expect(new Set(works.map(({ personId }) => personId)).size).toBe(size);

    expect(
      new Set(works.map(({ assignmentId, dueOn }) => `${assignmentId} ${toIso(dueOn)}`)).size,
    ).toBe(things.length);

    const messages = await world.db.query.teamsMessages.findMany({
      where: { kind: { ne: "invite" } },
    });

    expect(messages.map(({ kind, personId }) => [kind, personId])).toStrictEqual([
      ["newPeople", world.people.leo.id],
    ]);

    // Two of them have nobody else: one in no team, and one who leads theirs. They're Maya's to greet, behind
    // everybody Leo has.
    const alone = people.slice(-2).map(({ id }) => id);

    const { id: groupId } = foundRow(
      await world.db.insert(tables.teamsGroups).values({ name: "Night shift" }).returning(),
    );

    await world.db
      .delete(tables.teamsGroupPeople)
      .where(matching.teamsGroupPeople({ personId: { in: [...alone] } }));

    await world.db
      .insert(tables.teamsGroupPeople)
      .values({ groupId, joinedOn: now, leads: true, personId: alone[0] ?? "" });

    await world.db
      .update(tables.teamsWorks)
      .set({ dueOn: new Date("2026-06-03") })
      .where(
        matching.teamsWorks({
          assignment: { pathId, words: "Say hello" },
          personId: { in: [...alone] },
        }),
      );

    const { rows: forMaya } = await get(world, { as: "maya", capability: seeNewPeopleToMe });

    expect(forMaya.map(({ personId }) => personId).toSorted()).toStrictEqual(alone.toSorted());
  });
});
