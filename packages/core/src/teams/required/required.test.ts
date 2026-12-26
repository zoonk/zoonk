import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { addDays, addMonths, toIsoDay } from "@zoonk/utils/calendar-day";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { createRandomCode } from "../../_utils/random-code";
import { CERTIFICATE_CODE_LENGTH } from "../../certificates/certificate-contract";
import { ask, get } from "../_test-utils/ask-teams";
import { sheetOf } from "../_test-utils/files-of";
import { moveOurVersion, writeOurTrainings } from "../_test-utils/our-trainings";
import { type Persona, type TeamsWorld, makeTeamsWorld } from "../_test-utils/teams-world";
import { changeCompanySettings } from "../company/change-company";
import { give } from "../giving/give";
import { listGiveable } from "../giving/list-giveable";
import { takeMessage } from "../messages/send-messages";
import { changeGroupPeople } from "../people/change-group-people";
import { listPeople } from "../people/list-people";
import { sayAway } from "../people/say-away";
import { endStay, openStay } from "../people/stays";
import { readInspectorFile } from "../proof/inspector";
import { seeHome } from "../results/see-home";
import { bringBackWhoIsDue, oweReminders, renew } from "../today/company-day";
import { retireTraining } from "../trainings/change-training";
import { getEdition } from "../trainings/get-edition";
import { listTrainings } from "../trainings/list-trainings";
import { seeTraining } from "../trainings/see-training";
import { findGivingProblem } from "../trainings/whats-left";
import { listOurLessons } from "../try/our-lessons";
import { startWork } from "../work/finish-work";
import { getCompanyDay } from "./_utils/today";
import { addLaw, changeLawSchedule } from "./add-law";
import { changeLawCourse } from "./change-law-course";
import { excusePerson } from "./excuse";
import { seeLawChange, tellLawChange } from "./law-changes";
import { readLawList } from "./list-laws";
import { listRequired } from "./list-required";
import { readRequired } from "./read-required";
import { addSignedSheet, recordTaught } from "./record-taught";
import { saveLawPart } from "./save-law-part";
import { tickDuty } from "./tick-duty";

const YORK = "us-harassment-new-york";
const CALIFORNIA = "us-work-violence-california";
const NEW_YORK = { timeZone: "America/New_York" };
const FIRST_DAY = new Date("2026-03-02");
const ROOM = { at: "Albany", by: "Sam Okafor", day: "2026-04-07" };

const PART = {
  reportingChannel: "Write to people@finch.example, or use the form by the lockers.",
  workplaces: "The shop on Grand Street and the warehouse in Queens.",
};

async function setUp(
  world: TeamsWorld,
  cardId: string,
  schedule: string | null = null,
): Promise<string> {
  const { id } = await get(world, { capability: addLaw, sent: { cardId, schedule } });
  return id;
}

const SHOPS = "us-shop-violence-new-york";

describe("the laws of a place", () => {
  it("are all there whatever the company ticked, and what it ticked comes first", async () => {
    const world = await makeTeamsWorld();
    const list = () => get(world, { capability: readLawList, sent: {} });

    const idsOf = ({ sections }: Awaited<ReturnType<typeof list>>) =>
      new Set(sections.flatMap(({ laws }) => laws.map(({ cardId }) => cardId)));

    await get(world, { capability: changeCompanySettings, sent: { work: [] } });
    const before = await list();
    await get(world, { capability: changeCompanySettings, sent: { work: ["retail"] } });
    const after = await list();

    expect(idsOf(after)).toStrictEqual(idsOf(before));

    expect(after.sections[1]).toMatchObject({
      about: { activity: "retail", isPicked: true },
      laws: expect.arrayContaining([
        expect.objectContaining({
          cardId: SHOPS,
          rounds: [
            { everyMonths: 24, monthsAtFirst: null, often: "says" },
            { everyMonths: 12, monthsAtFirst: null, often: "says" },
          ],
          trainingId: null,
        }),
      ]),
    });
  });

  it("wait for the state where states have laws of their own, and open another place’s without moving the company", async () => {
    const world = await makeTeamsWorld();
    await world.db.update(tables.teamsCompanies).set({ region: null });

    await expect(get(world, { capability: readLawList, sent: {} })).resolves.toMatchObject({
      asksRegion: true,
      sections: [],
    });

    await expect(
      get(world, { capability: readLawList, sent: { place: "US-CA" } }),
    ).resolves.toMatchObject({
      asksRegion: false,
      isElsewhere: true,
      place: { country: "US", region: "CA" },
    });

    await expect(world.db.query.teamsCompanies.findFirst().then(foundRow)).resolves.toMatchObject({
      region: null,
    });
  });

  it("go on the company’s list by its word alone, and leave it the same way", async () => {
    await writeOurTrainings(YORK);
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, YORK);

    const listed = async () => {
      const { trainings } = await get(world, { capability: listRequired });
      return trainings.map(({ id }) => id);
    };

    await expect(listed()).resolves.toContain(trainingId);

    await get(world, { capability: retireTraining, sent: { trainingId } });

    await expect(listed()).resolves.not.toContain(trainingId);
    await expect(setUp(world, YORK)).resolves.toBe(trainingId);
    await expect(listed()).resolves.toContain(trainingId);
  });
});

describe("a law with more than one schedule", () => {
  it("sets no date until the company says which is its own, and then dates what it gave", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, SHOPS);
    const { carla } = world.people;

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await get(world, {
      capability: recordTaught,
      sent: { ...ROOM, personIds: [carla.id], trainingId },
    });

    const pick = (schedule: string | null) =>
      ask(world, { capability: changeLawSchedule, sent: { schedule, trainingId } });

    const see = async () => {
      const assignment = await world.db.query.teamsAssignments
        .findFirst({ where: { trainingId } })
        .then(foundRow);

      const { lawGiving, lawSchedule } = await get(world, {
        capability: readRequired,
        sent: { trainingId },
      });

      return {
        every: assignment.everyMonths,
        isUndecided: lawGiving?.groups[0]?.isUndecided,
        lawSchedule,
      };
    };

    const proof = await world.db.query.teamsProofs.findFirst({ where: { trainingId } });

    expect(proof).toMatchObject({ doneOn: new Date(ROOM.day), validUntil: null });

    await expect(see()).resolves.toStrictEqual({
      every: null,
      isUndecided: true,
      lawSchedule: null,
    });

    await expect(pick("medium")).resolves.toStrictEqual({ status: "notFound" });
    await expect(pick("small")).resolves.toMatchObject({ status: "ready" });

    await expect(see()).resolves.toStrictEqual({
      every: 24,
      isUndecided: false,
      lawSchedule: "small",
    });

    await expect(pick("large")).resolves.toMatchObject({ status: "ready" });
    await expect(see()).resolves.toMatchObject({ every: 12, lawSchedule: "large" });

    // A record is never changed, whatever the company says later.
    await expect(
      world.db.query.teamsProofs.findFirst({ where: { trainingId } }),
    ).resolves.toStrictEqual(proof);
  });

  it("keeps a round the company set by itself", async () => {
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, SHOPS, "small");

    await world.db
      .insert(tables.teamsAssignments)
      .values({
        everyMonths: 6,
        forEveryone: true,
        givenById: world.people.victor.id,
        isRoundPicked: true,
        kind: "training",
        trainingId,
        whoeverJoins: true,
      });

    await get(world, { capability: changeLawSchedule, sent: { schedule: "large", trainingId } });

    await expect(
      world.db.query.teamsAssignments.findFirst({ where: { trainingId } }),
    ).resolves.toMatchObject({ everyMonths: 6 });
  });
});

describe("a law on the company’s list", () => {
  it("can’t be given before it says who answers questions, nor once that’s taken away, and its policy can wait", async () => {
    await writeOurTrainings(YORK);
    const world = await makeTeamsWorld();
    const { elena, former, leo } = world.people;

    const trainingId = await setUp(world, YORK);

    const save = (sent: Record<string, unknown>) =>
      ask(world, { capability: saveLawPart, sent: { trainingId, ...sent } });

    const before = await get(world, { capability: readRequired, sent: { trainingId } });

    expect(before).toMatchObject({ isReady: false, missingNeeds: ["contacts"] });

    await expect(save({ words: PART })).resolves.toMatchObject({
      data: { isReady: false, missing: ["contacts"] },
    });

    await expect(save({ answererId: former.id })).resolves.toStrictEqual({ status: "notFound" });

    await expect(save({ answererId: leo.id, otherAnswererId: leo.id })).resolves.toStrictEqual({
      reason: "samePerson",
      status: "refused",
    });

    await expect(save({ answererId: leo.id })).resolves.toMatchObject({
      data: { isReady: true, missing: [] },
    });

    const { decisions } = await get(world, { capability: seeHome, sent: {} });

    expect(decisions).toContainEqual(
      expect.objectContaining({ id: trainingId, kind: "yourPart", left: 1 }),
    );

    await expect(
      save({
        answererId: leo.id,
        otherAnswererId: elena.id,
        policy: { language: "en", title: "Respect at Finch", words: "Tell Leo or Elena." },
      }),
    ).resolves.toMatchObject({ data: { isReady: true, missing: [] } });

    await expect(save({ answererId: null })).resolves.toStrictEqual({
      reason: "stillNeeded",
      status: "refused",
    });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({
      isReady: true,
      part: {
        answerer: { name: "Leo Martins" },
        policy: { title: "Respect at Finch" },
        words: PART,
      },
    });
  });

  it("can be given with one person to ask, who is there today, and its papers later", async () => {
    const FOOD = "br-food";
    await writeOurTrainings(FOOD);
    const world = await makeTeamsWorld();
    await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });
    const trainingId = await setUp(world, FOOD);
    const { db: client, organizationId, people } = world;

    const outside = foundRow(
      await client
        .insert(tables.teamsPeople)
        .values({ approvedAt: new Date(), name: "Tomás Rocha" })
        .returning(),
    );

    const listed = async (sent: { isInside?: true }) => {
      const { people: found } = await get(world, {
        capability: listPeople,
        sent: { ...sent, search: "Tomás" },
      });

      return found.map(({ id }) => id);
    };

    await expect(listed({})).resolves.toStrictEqual([outside.id]);
    await expect(listed({ isInside: true })).resolves.toStrictEqual([]);

    await expect(
      ask(world, { capability: saveLawPart, sent: { answererId: outside.id, trainingId } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      get(world, { capability: saveLawPart, sent: { answererId: people.maya.id, trainingId } }),
    ).resolves.toStrictEqual({ isReady: true, missing: [] });

    await expect(
      db.transaction((tx) => findGivingProblem(tx, { organizationId, trainingId })),
    ).resolves.toBeNull();
  });

  it("is recorded by hand while we’re still writing its course, and given once it’s there", async () => {
    const DATA = "us-customer-data";
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, DATA);
    const { carla, maya } = world.people;

    await get(world, { capability: saveLawPart, sent: { answererId: maya.id, trainingId } });

    const see = () => get(world, { capability: readRequired, sent: { trainingId } });

    const listNames = async () => {
      const { trainings } = await get(world, { capability: listGiveable });
      return trainings.map(({ id }) => id);
    };

    await expect(see()).resolves.toMatchObject({ isReady: true, takesClass: true, taught: "soon" });
    await expect(listNames()).resolves.not.toContain(trainingId);

    await expect(
      get(world, {
        capability: recordTaught,
        sent: { ...ROOM, personIds: [carla.id], trainingId },
      }),
    ).resolves.toMatchObject({ done: 1, left: [] });

    await expect(see()).resolves.toMatchObject({ all: 1, done: 1 });

    await writeOurTrainings(DATA);

    await expect(see()).resolves.toMatchObject({ all: 1, done: 1, taught: "here" });
    await expect(listNames()).resolves.toContain(trainingId);
  });

  it("comes back as its law asks, and one somebody gave once isn't said to be once by law", async () => {
    await writeOurTrainings(YORK);
    const world = await makeTeamsWorld();

    const { id: trainingId } = foundRow(
      await world.db
        .insert(tables.teamsTrainings)
        .values({ cardId: YORK, state: "ready", title: "Harassment at work" })
        .returning(),
    );

    const giveIt = async (more: { everyMonths?: null } = {}) => {
      const { assignmentId } = await get(world, {
        capability: give,
        sent: {
          ...more,
          by: null,
          to: { kind: "everyone" },
          what: { kind: "training", trainingId },
          whoeverJoins: true,
        },
      });

      return world.db.query.teamsAssignments
        .findFirst({ where: { id: assignmentId } })
        .then(foundRow);
    };

    await expect(giveIt({ everyMonths: null })).resolves.toMatchObject({
      everyMonths: null,
      isRoundPicked: true,
    });

    const { trainings } = await get(world, { capability: listRequired });

    expect(trainings.find(({ id }) => id === trainingId)).toMatchObject({ everyMonths: 12 });

    await expect(giveIt()).resolves.toMatchObject({ everyMonths: 12, isRoundPicked: false });
  });

  it("with more hours than our course has is given another way, and counts once somebody says who took it", async () => {
    const ILLINOIS = "us-harassment-illinois";
    await writeOurTrainings(ILLINOIS);
    const world = await makeTeamsWorld();

    await world.db.update(tables.teamsCompanies).set({ region: "IL" });

    const trainingId = await setUp(world, ILLINOIS, "illinois");

    const howTaught = async () => {
      const { taught } = await get(world, { capability: readRequired, sent: { trainingId } });
      return taught;
    };

    await expect(howTaught()).resolves.toBe("here");

    await get(world, { capability: changeLawSchedule, sent: { schedule: "chicago", trainingId } });

    await expect(howTaught()).resolves.toBe("elsewhere");

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    await expect(
      getEdition({ language: "en", organizationId: world.organizationId, trainingId }),
    ).resolves.toBeNull();

    await expect(
      ask(world, { capability: changeLawCourse, sent: { trainingId } }),
    ).resolves.toStrictEqual({ reason: "notWritten", status: "refused" });

    await expect(
      get(world, {
        capability: recordTaught,
        sent: {
          at: "Chicago",
          by: "Sam Okafor",
          day: "2026-04-07",
          personIds: [world.people.carla.id],
          trainingId,
        },
      }),
    ).resolves.toMatchObject({ done: 1 });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ all: 1, taught: "elsewhere" });

    await expect(
      world.db.query.teamsProofs.findFirst({ where: { trainingId } }),
    ).resolves.toMatchObject({ minimumMet: null });
  });

  it("keeps who ticked what the company does itself, until somebody else says it isn’t done", async () => {
    await writeOurTrainings(YORK);
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, YORK);
    const policy = { language: "en", title: "Respect at Finch", words: "Tell Leo or Elena." };

    const tick = (as: Persona, isDone: boolean) =>
      ask(world, {
        as,
        capability: tickDuty,
        sent: { askId: "written-notice", isDone, trainingId },
      });

    const dutyOf = async (id: string) => {
      const { duties } = await get(world, { capability: readRequired, sent: { trainingId } });
      return duties.find((duty) => duty.id === id)?.done;
    };

    // What the company writes at the same moment doesn't take the tick with it.
    const [ticked] = await Promise.all([
      tick("maya", true),
      get(world, { capability: saveLawPart, sent: { policy, trainingId, words: PART } }),
    ]);

    expect(ticked).toMatchObject({ status: "ready" });

    await expect(dutyOf("written-notice")).resolves.toMatchObject({
      by: "Maya Torres",
      how: "ticked",
    });

    await expect(dutyOf("policy")).resolves.toBeUndefined();

    const readFile = async () => {
      const { trainings } = await get(world, { capability: readInspectorFile });
      return trainings.find(({ id }) => id === trainingId)?.duties;
    };

    await expect(readFile()).resolves.toMatchObject([{ by: "Maya Torres", id: "written-notice" }]);

    await expect(tick("victor", true)).resolves.toStrictEqual({
      reason: "already",
      status: "refused",
    });

    await expect(tick("victor", false)).resolves.toMatchObject({ status: "ready" });
    await expect(dutyOf("written-notice")).resolves.toBeNull();

    // With nobody given it and nothing done, it says nothing of the company, so its paper doesn't have it.
    await expect(readFile()).resolves.toBeUndefined();
  });

  it("asked twice at once is on the list once", async () => {
    const world = await makeTeamsWorld();
    const asks = [0, 1].map(() => setUp(world, "us-forklifts"));

    expect(new Set(await Promise.all(asks)).size).toBe(1);
  });
});

describe("a day in the room", () => {
  let world: TeamsWorld;
  let trainingId: string;

  beforeAll(async () => {
    world = await makeTeamsWorld();

    await world.db.update(tables.teamsCompanies).set({ country: "BR", region: null });

    trainingId = await setUp(world, "br-heights");

    await get(world, {
      capability: saveLawPart,
      sent: { technicalLead: { name: "Renata Prado", qualification: "Engineer" }, trainingId },
    });
  });

  const room = (personas: readonly Persona[]) => ({
    at: "Curitiba",
    by: "Sam Okafor, safety engineer",
    day: "2026-04-07",
    personIds: personas.map((persona) => world.people[persona].id),
    trainingId,
  });

  const teach = (personas: readonly Persona[]) =>
    get(world, { capability: recordTaught, sent: room(personas) });

  it("counts for whoever was there once their signed sheet is, given before or not", async () => {
    await expect(teach(["carla", "elena"])).resolves.toStrictEqual({
      began: [],
      done: 0,
      left: [world.people.carla.id, world.people.elena.id]
        .toSorted()
        .map((personId) => ({ personId, what: "sheet" })),
    });

    const waiting = await get(world, { capability: readRequired, sent: { trainingId } });

    expect(waiting).toMatchObject({ all: 2, done: 0 });

    expect(waiting.missing.map(({ left, name }) => [name, left])).toStrictEqual([
      ["Carla Mendes", "sheet"],
      ["Elena Petrova", "sheet"],
    ]);

    const workIds = waiting.missing.flatMap(({ workId }) => workId ?? []);

    await expect(
      ask(world, {
        capability: addSignedSheet,
        sent: { sheet: sheetOf(crypto.randomUUID()), workIds },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    const sheet = sheetOf(world.organizationId);
    const [workId = ""] = workIds;

    await expect(
      get(world, {
        capability: addSignedSheet,
        sent: { sheet: `${sheet}?again=1`, workIds: [workId] },
      }),
    ).resolves.toStrictEqual({ done: 1, open: 0 });

    await expect(
      world.db.query.teamsProofs.findFirst({ where: { workId } }),
    ).resolves.toMatchObject({ fileUrl: sheet });

    const { given, next, trainings } = await get(world, { capability: listRequired });

    expect(given).toStrictEqual({ all: 2, done: 1 });
    expect(next).toStrictEqual({ day: null, isLate: false, people: 1 });

    expect(trainings.find(({ id }) => id === trainingId)).toMatchObject({
      all: 2,
      done: 1,
      everyMonths: 24,
      isWaiting: false,
      taught: "inPerson",
    });
  });

  it("is one class when it’s sent again, as after an answer that got lost", async () => {
    await expect(teach(["carla", "elena"])).resolves.toStrictEqual({
      began: [],
      done: 0,
      left: [{ personId: world.people.elena.id, what: "sheet" }],
    });

    await expect(
      world.db.$count(tables.teamsWorks, eq(tables.teamsWorks.trainingId, trainingId)),
    ).resolves.toBe(2);
  });

  it("isn’t recorded before it happened, or for somebody of another team", async () => {
    await expect(
      ask(world, { capability: recordTaught, sent: { ...room(["carla"]), day: "2099-01-01" } }),
    ).resolves.toStrictEqual({ reason: "notYet", status: "refused" });

    await expect(
      ask(world, { as: "leo", capability: recordTaught, sent: room(["carla"]) }),
    ).resolves.toStrictEqual({ status: "notFound" });
  });

  it("isn’t recorded, signed or excused by a lead for themselves", async () => {
    const itself = { reason: "notYourself", status: "refused" };
    const day = { at: "Albany", by: "Sam Okafor", day: "2026-04-07" };

    const answers = await Promise.all([
      ask(world, {
        as: "leo",
        capability: recordTaught,
        sent: { ...day, personIds: [world.people.leo.id], trainingId: world.refunds.trainingId },
      }),
      ask(world, {
        as: "leo",
        capability: addSignedSheet,
        sent: { sheet: sheetOf(world.organizationId), workIds: [world.refunds.workOf("leo")] },
      }),
      ask(world, {
        as: "leo",
        capability: excusePerson,
        sent: { until: "2099-01-01", why: null, workId: world.refunds.workOf("leo") },
      }),
    ]);

    expect(answers).toStrictEqual([itself, itself, itself]);
  });

  it("leaves out somebody excused from it until their day, with the reason", async () => {
    const { missing } = await get(world, { capability: readRequired, sent: { trainingId } });
    const [person] = missing;

    await get(world, {
      capability: excusePerson,
      sent: { until: "2099-01-01", why: "Took it at Lakeside", workId: person?.workId },
    });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({
      all: 1,
      done: 1,
      missing: [
        { excused: { until: "2099-01-01", why: "Took it at Lakeside" }, name: person?.name },
      ],
    });

    await expect(get(world, { capability: listRequired })).resolves.toMatchObject({ next: null });
  });
});

describe("somebody who's away", () => {
  it("isn't counted by any course nor written to, and comes back by themselves", async () => {
    const world = await makeTeamsWorld();
    const { db: client, organizationId, people, refunds } = world;
    const { trainingId } = refunds;
    const now = new Date();
    const inDays = (days: number) => toIsoDay(addDays(getCompanyDay(NEW_YORK, now), days));
    const due = new Date(inDays(7));

    await client
      .update(tables.teamsWorks)
      .set({ dueOn: due })
      .where(eq(tables.teamsWorks.trainingId, trainingId));

    await client.update(tables.teamsWorks).set({ createdAt: FIRST_DAY });

    const read = () => get(world, { capability: readRequired, sent: { trainingId } });
    const before = await read();

    await get(world, {
      capability: sayAway,
      sent: { away: { from: inDays(0), until: inDays(3) }, personId: people.nina.id },
    });

    await get(world, {
      capability: excusePerson,
      sent: { until: inDays(30), why: null, workId: refunds.workOf("noah") },
    });

    const during = await read();

    const excusedOf = (name: string) =>
      during.missing.find((person) => person.name === name)?.excused;

    expect(during.all).toBe(before.all - 2);
    expect(excusedOf("Nina Park")).toStrictEqual({ isAway: true, until: inDays(3), why: null });

    expect(excusedOf("Noah Fischer")).toStrictEqual({
      isAway: false,
      until: inDays(30),
      why: null,
    });

    await oweReminders({ now, organizationId });
    const reminders = await client.query.teamsMessages.findMany({ where: { kind: "dueSoon" } });
    const written = reminders.map(({ personId }) => personId);

    expect(written).toContain(people.marcus.id);
    expect(written).not.toContain(people.noah.id);

    // Nina's waits until she's back, and by then her day moved.
    await expect(
      Promise.all(
        reminders
          .filter(({ personId }) => personId === people.nina.id)
          .map(({ id }) => takeMessage({ id, now })),
      ),
    ).resolves.not.toContainEqual(expect.anything());

    await bringBackWhoIsDue({ now: addDays(now, 3), organizationId });
    const after = await read();

    expect(after.all).toBe(before.all - 1);

    expect(after.missing.find(({ id }) => id === people.nina.id)).toMatchObject({
      dueOn: inDays(10),
      excused: null,
    });
  });
});

describe("a leave that's over by the time somebody says it", () => {
  it("moves their days once, however many times the same press arrives", async () => {
    const world = await makeTeamsWorld();
    const { db: client, people, refunds } = world;
    const today = getCompanyDay(NEW_YORK, new Date());
    const id = refunds.workOf("nina");
    const inDays = (days: number) => toIsoDay(addDays(today, days));

    await client
      .update(tables.teamsWorks)
      .set({ createdAt: addDays(today, -60), dueOn: addDays(today, 5) })
      .where(eq(tables.teamsWorks.id, id));

    const say = (from: number, until: number) =>
      ask(world, {
        capability: sayAway,
        sent: { away: { from: inDays(from), until: inDays(until) }, personId: people.nina.id },
      });

    const answers = await Promise.all([say(-14, 0), say(-14, 0)]);
    await say(-14, 0);

    expect(answers).toMatchObject([{ status: "ready" }, { status: "ready" }]);

    const read = () => client.query.teamsWorks.findFirst({ where: { id } }).then(foundRow);

    await expect(read()).resolves.toMatchObject({ dueOn: addDays(today, 19) });

    // Another leave is another one.
    await say(-30, -27);

    await expect(read()).resolves.toMatchObject({ dueOn: addDays(today, 22) });
  });
});

describe("a company's own course taught in a room", () => {
  it("is done for whoever was there, with who taught it on the proof, given before or not", async () => {
    const world = await makeTeamsWorld();
    const { db: client, people, refunds } = world;
    const personIds = [people.marcus.id, people.carla.id];

    await expect(
      get(world, {
        capability: recordTaught,
        sent: {
          at: "Albany",
          by: "Sam Okafor",
          day: "2026-04-07",
          personIds,
          trainingId: refunds.trainingId,
        },
      }),
    ).resolves.toStrictEqual({ began: [], done: 2, left: [] });

    const proofs = await client.query.teamsProofs.findMany({
      where: { personId: { in: [...personIds] }, trainingId: refunds.trainingId },
    });

    expect(
      proofs.map(({ result, source, taughtBy, title }) => ({ result, source, taughtBy, title })),
    ).toStrictEqual(
      personIds.map(() => ({
        result: null,
        source: "inPerson",
        taughtBy: "Sam Okafor",
        title: "Refunds after 30 days",
      })),
    );
  });
});

async function learnAlone(
  { db: client, people }: TeamsWorld,
  { hasTest, persona, trainingId }: { hasTest: boolean; persona: Persona; trainingId: string },
): Promise<void> {
  const { id: personId, userId } = people[persona];
  const where = { doneOn: { isNull: true }, personId, trainingId } satisfies Filter<"teamsWorks">;
  const { id: workId } = foundRow(await client.query.teamsWorks.findFirst({ where }));

  await client
    .insert(tables.teamsOwnParts)
    .values(
      [false, true].map((isCheck, position) => ({
        doneAt: isCheck && !hasTest ? null : FIRST_DAY,
        isCheck,
        language: "en",
        lessonId: crypto.randomUUID(),
        lessonVersion: 1,
        position,
        trainingId,
        userId,
        workId,
      })),
    );

  await client
    .update(tables.teamsWorks)
    .set({ startedOn: FIRST_DAY, ...(hasTest && { result: "passed" }) })
    .where(eq(tables.teamsWorks.id, workId));
}

async function askToSign({ db: client }: TeamsWorld, trainingId: string): Promise<void> {
  const text = { hash: "rules", kind: "policy" as const, language: "en", words: "Ask first." };
  await client.insert(tables.teamsTexts).values(text);

  await client
    .update(tables.teamsTrainings)
    .set({ policyHash: text.hash, state: "ready" })
    .where(eq(tables.teamsTrainings.id, trainingId));
}

function toLeft(people: readonly { left: string | null; name: string }[]) {
  return Object.fromEntries(people.map(({ left, name }) => [name.split(" ")[0] ?? "", left]));
}

async function readLeft(world: TeamsWorld, trainingId: string) {
  const [{ missing }, file] = await Promise.all([
    get(world, { capability: readRequired, sent: { trainingId } }),
    get(world, { capability: readInspectorFile, sent: { shown: { trainingIds: [trainingId] } } }),
  ]);

  return { file: toLeft(file.trainings[0]?.missing ?? []), page: toLeft(missing) };
}

describe("a class in a room", () => {
  it("is one class, with one record each, when it’s sent three times at once", async () => {
    const world = await makeTeamsWorld();
    const { db: client, people, refunds } = world;
    const { trainingId } = refunds;
    const personIds = [people.carla.id, people.elena.id];
    const sent = { ...ROOM, personIds, trainingId };
    const record = () => get(world, { capability: recordTaught, sent });
    await Promise.all([record(), record(), record()]);
    const of = { personId: { in: [...personIds] }, trainingId } satisfies Filter<"teamsProofs">;

    await expect(client.$count(tables.teamsProofs, matching.teamsProofs(of))).resolves.toBe(2);
    await expect(client.$count(tables.teamsWorks, matching.teamsWorks(of))).resolves.toBe(2);
  });

  it("is recorded only where it gives something, and the page says so first", async () => {
    await writeOurTrainings(YORK, CALIFORNIA);
    const world = await makeTeamsWorld();
    const { db: client, forklifts, people, refunds } = world;

    const record = async (trainingId: string) => {
      await client
        .update(tables.teamsTrainings)
        .set({ state: "ready" })
        .where(eq(tables.teamsTrainings.id, trainingId));

      const { takesClass } = await get(world, { capability: readRequired, sent: { trainingId } });

      const answer = await ask(world, {
        capability: recordTaught,
        sent: { ...ROOM, personIds: [people.carla.id], trainingId },
      });

      return { answer, takesClass };
    };

    const accepted = { answer: { status: "ready" }, takesClass: true };
    const refused = { answer: { reason: "notInRoom", status: "refused" }, takesClass: false };

    const york = await setUp(world, YORK);

    await expect(record(york)).resolves.toStrictEqual(refused);

    await get(world, { capability: changeLawCourse, sent: { trainingId: york } });

    await expect(record(york)).resolves.toStrictEqual(refused);

    await expect(
      client.$count(tables.teamsWorks, eq(tables.teamsWorks.trainingId, york)),
    ).resolves.toBe(0);

    await expect(record(refunds.trainingId)).resolves.toMatchObject(accepted);
    await expect(record(forklifts.trainingId)).resolves.toMatchObject(accepted);

    await client.update(tables.teamsCompanies).set({ region: "CA" });

    await expect(record(await setUp(world, CALIFORNIA))).resolves.toMatchObject(accepted);
  });
});

describe("what the company hears is left", () => {
  it("is the signature once it’s all that is, and never how far somebody is who learns alone", async () => {
    const world = await makeTeamsWorld();
    const { people, refunds } = world;
    const { trainingId } = refunds;
    await askToSign(world, trainingId);

    await expect(
      get(world, {
        capability: recordTaught,
        sent: { ...ROOM, personIds: [people.marcus.id], trainingId },
      }),
    ).resolves.toStrictEqual({
      began: [],
      done: 0,
      left: [{ personId: people.marcus.id, what: "signature" }],
    });

    await learnAlone(world, { hasTest: false, persona: "nina", trainingId });
    await learnAlone(world, { hasTest: true, persona: "noah", trainingId });

    const left = {
      Aisha: null,
      Leo: null,
      Marcus: "signature",
      Nina: null,
      Noah: "signature",
      Priya: null,
    };

    await expect(readLeft(world, trainingId)).resolves.toStrictEqual({ file: left, page: left });
  });

  it("is the same for everybody taught in a room, whatever they did of a law’s lessons", async () => {
    await writeOurTrainings(CALIFORNIA);
    const world = await makeTeamsWorld();
    await world.db.update(tables.teamsCompanies).set({ region: "CA" });
    const { carla, elena } = world.people;
    const trainingId = await setUp(world, CALIFORNIA);
    await askToSign(world, trainingId);
    const personIds = [carla.id, elena.id];

    await expect(
      get(world, { capability: recordTaught, sent: { ...ROOM, personIds, trainingId } }),
    ).resolves.toStrictEqual({
      began: [],
      done: 0,
      left: personIds.toSorted().map((personId) => ({ personId, what: "lessons" })),
    });

    await learnAlone(world, { hasTest: false, persona: "carla", trainingId });
    const left = { Carla: "lessons", Elena: "lessons" };

    await expect(readLeft(world, trainingId)).resolves.toStrictEqual({ file: left, page: left });
  });

  it("is read as many times for everybody as for one", async () => {
    const world = await makeTeamsWorld();
    const { people, refunds } = world;
    const { trainingId } = refunds;
    await askToSign(world, trainingId);

    const count = async () => {
      const reads = await Promise.all([
        countDatabaseStatements(() =>
          get(world, { capability: readRequired, sent: { trainingId } }),
        ),
        countDatabaseStatements(() =>
          get(world, {
            capability: readInspectorFile,
            sent: { shown: { trainingIds: [trainingId] } },
          }),
        ),
      ]);

      return reads.map(({ statements }) => statements);
    };

    const teach = (personas: readonly Persona[]) =>
      get(world, {
        capability: recordTaught,
        sent: { ...ROOM, personIds: personas.map((persona) => people[persona].id), trainingId },
      });

    await teach(["marcus"]);
    const forOne = await count();
    await teach(["carla", "elena", "leo", "nina", "noah", "priya"]);

    await expect(count()).resolves.toStrictEqual(forOne);
  });
});

describe("a law's course nobody changed", () => {
  it("opens to read before it's given, and never as an empty draft", async () => {
    await writeOurTrainings(YORK);
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, YORK);

    const [training, trainings, home, lessons] = await Promise.all([
      get(world, { as: "writer", capability: seeTraining, sent: { trainingId } }),
      get(world, { as: "writer", capability: listTrainings }),
      get(world, { capability: seeHome }),
      listOurLessons({ cardId: YORK, locale: "en" }),
    ]);

    expect(training).toMatchObject({ editions: [], law: { cardId: YORK, taught: "here" } });
    expect(lessons?.length).toBeGreaterThan(1);
    expect(lessons?.every(({ id }) => id !== null)).toBe(true);

    expect(trainings.find(({ id }) => id === trainingId)).toMatchObject({
      isOurs: true,
      lessons: lessons?.length,
      state: "draft",
    });

    expect(home.decisions).toContainEqual({
      id: trainingId,
      kind: "yourPart",
      left: expect.any(Number),
      title: training.title,
    });

    await get(world, { capability: changeLawCourse, sent: { trainingId } });

    await expect(
      get(world, { as: "writer", capability: seeTraining, sent: { trainingId } }),
    ).resolves.toMatchObject({ law: null });
  });
});

describe("a year later", () => {
  it("asks again a month before, and still counts whoever is good until their day", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      vi.setSystemTime("2026-04-07T15:00:00.000Z");
      const world = await makeTeamsWorld();
      const trainingId = world.forklifts.trainingId;

      const everybody = {
        at: "Albany",
        by: "Sam Okafor",
        day: "2026-04-07",
        personIds: [world.people.carla.id],
        trainingId,
      };

      await get(world, { capability: recordTaught, sent: everybody });

      const read = () => get(world, { capability: readRequired, sent: { trainingId } });

      await expect(read()).resolves.toMatchObject({ all: 1, done: 1, missing: [] });

      vi.setSystemTime("2029-04-07T15:00:00.000Z");

      await expect(read()).resolves.toMatchObject({ all: 1, done: 1 });

      vi.setSystemTime("2029-04-08T15:00:00.000Z");

      await expect(read()).resolves.toMatchObject({ all: 1, done: 0 });
    } finally {
      vi.useRealTimers();
    }
  });

  it("asks whoever did it elsewhere too, by the company's own year when the paper has no last day", async () => {
    const world = await makeTeamsWorld();
    const { db: client, organizationId, people, refunds } = world;
    const { trainingId } = refunds;
    const today = getCompanyDay(NEW_YORK, new Date());

    await client
      .update(tables.teamsAssignments)
      .set({ everyMonths: 12 })
      .where(eq(tables.teamsAssignments.trainingId, trainingId));

    await client.delete(tables.teamsWorks).where(eq(tables.teamsWorks.trainingId, trainingId));

    await client.insert(tables.teamsProofs).values(
      (
        [
          ["nina", 11],
          ["noah", 12],
          ["priya", 13],
        ] as const
      ).map(([persona, monthsAgo]) => ({
        code: createRandomCode(CERTIFICATE_CODE_LENGTH),
        doneOn: addMonths(today, -monthsAgo),
        personId: people[persona].id,
        personName: persona,
        source: "elsewhere",
        title: "Refunds",
        trainingId,
      })),
    );

    const personIds = [people.nina.id, people.noah.id, people.priya.id];
    await renew({ now: new Date(), organizationId, personIds });

    // Only whoever's year is over hasn't got it.
    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ all: 3, done: 2, missing: [{ id: people.priya.id }] });
  });

  it("leaves out whoever changed teams once theirs is over, since nobody asks them again", async () => {
    const world = await makeTeamsWorld();
    const { db: client, lifting, organizationId, people } = world;
    const { trainingId } = lifting;
    const today = getCompanyDay(NEW_YORK, new Date());
    const doneOn = addMonths(today, -13);
    const workOf = { [people.carla.id]: "carla", [people.elena.id]: "elena" } as const;

    await client
      .update(tables.teamsAssignments)
      .set({ everyMonths: 12 })
      .where(eq(tables.teamsAssignments.trainingId, trainingId));

    await client
      .update(tables.teamsWorks)
      .set({ doneOn, startedOn: doneOn })
      .where(eq(tables.teamsWorks.trainingId, trainingId));

    await client
      .insert(tables.teamsProofs)
      .values(
        Object.entries(workOf).map(([personId, persona]) => ({
          code: createRandomCode(CERTIFICATE_CODE_LENGTH),
          doneOn,
          personId,
          personName: persona,
          source: "here",
          title: "Safe lifting",
          trainingId,
          validUntil: addMonths(doneOn, 12),
          workId: lifting.workOf(persona),
        })),
      );

    const warehouse = { groupId: world.groupId("Warehouse"), remove: [people.carla.id] };
    await get(world, { capability: changeGroupPeople, sent: { groups: [warehouse] } });
    await renew({ now: new Date(), organizationId, personIds: [people.carla.id, people.elena.id] });

    await expect(
      get(world, { capability: readRequired, sent: { trainingId } }),
    ).resolves.toMatchObject({ all: 1, done: 0, missing: [{ id: people.elena.id }] });
  });
});

describe("three years with a law", () => {
  it("come around 30 days ahead, for somebody who left and came back too, on the course as it is by then", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      vi.setSystemTime("2026-04-07T15:00:00.000Z");
      const world = await makeTeamsWorld();
      const { db: client, organizationId } = world;
      const { carla, elena } = world.people;
      const { trainingId } = world.forklifts;
      const personIds = [carla.id, elena.id];

      const assignment = foundRow(
        await client
          .insert(tables.teamsAssignments)
          .values({ everyMonths: 36, kind: "training", trainingId })
          .returning(),
      );

      if (personIds.length > 0) {
        await client
          .insert(tables.teamsAssignmentTargets)
          .values(personIds.map((personId) => ({ assignmentId: assignment.id, personId })));
      }

      const teach = (day: string) =>
        get(world, {
          capability: recordTaught,
          sent: { at: "Albany", by: "Sam Okafor", day, personIds, trainingId },
        });

      const renewOn = async (day: string) => {
        vi.setSystemTime(`${day}T15:00:00.000Z`);
        await renew({ now: new Date(), organizationId, personIds });

        return client.query.teamsWorks.findMany({
          columns: { dueOn: true, personId: true },
          where: { doneOn: { isNull: true }, trainingId },
        });
      };

      await teach("2026-04-07");

      vi.setSystemTime("2026-06-01T15:00:00.000Z");

      await db.transaction((tx) =>
        endStay(tx, { now: new Date(), organizationId, personId: carla.id }),
      );

      await client
        .update(tables.teamsTrainings)
        .set({ version: 2 })
        .where(eq(tables.teamsTrainings.id, trainingId));

      vi.setSystemTime("2026-08-03T15:00:00.000Z");

      await db.transaction((tx) =>
        openStay(tx, { now: new Date(), organizationId, personId: carla.id }),
      );

      await expect(renewOn("2029-03-07")).resolves.toStrictEqual([]);

      const again = await renewOn("2029-03-08");
      const next = { dueOn: new Date("2029-04-07") };

      expect(new Map(again.map(({ personId, ...work }) => [personId, work]))).toStrictEqual(
        new Map([
          [carla.id, next],
          [elena.id, next],
        ]),
      );

      await expect(renewOn("2029-03-09")).resolves.toHaveLength(2);

      const read = () => get(world, { capability: readRequired, sent: { trainingId } });

      await expect(read()).resolves.toMatchObject({ all: 2, done: 2 });

      await teach("2029-03-09");

      const proofs = await client.query.teamsProofs.findMany({
        orderBy: { doneOn: "asc" },
        where: { personId: carla.id, trainingId },
      });

      expect(proofs).toMatchObject([
        { trainingVersion: 1, validUntil: new Date("2029-04-07") },
        { trainingVersion: 2, validUntil: new Date("2032-03-09") },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("a law that changes", () => {
  it("is on the list by its day, and those who took the old course hear what’s new once", async () => {
    vi.useFakeTimers({ now: new Date("2027-01-15T15:00:00Z"), toFake: ["Date"] });
    await writeOurTrainings(YORK);
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, YORK);
    const { nina } = world.people;

    await world.db
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId));

    const assignment = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({ forEveryone: true, kind: "training", trainingId })
        .returning(),
    );

    await world.db
      .insert(tables.teamsWorks)
      .values({
        assignmentId: assignment.id,
        doneOn: new Date("2027-01-10"),
        kind: "training",
        personId: nina.id,
        trainingId,
        trainingVersion: 1,
      });

    const { trainings } = await get(world, { capability: listRequired });

    expect(trainings.find(({ id }) => id === trainingId)?.changesOn).toBe("2027-02-18");

    await expect(
      get(world, { capability: seeLawChange, sent: { trainingId } }),
    ).resolves.toMatchObject({
      changes: [{ duties: [{ done: null, id: "receipt" }], hearBy: null, since: "2027-02-18" }],
      hasNews: false,
    });

    const tell = () => ask(world, { capability: tellLawChange, sent: { trainingId } });

    await expect(tell()).resolves.toStrictEqual({ reason: "nothingNew", status: "refused" });

    await moveOurVersion(YORK);
    const answers = await Promise.all([tell(), tell()]);

    expect(answers.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

    const news = await world.db.query.teamsWorks.findMany({ where: { kind: "news" } });

    expect(news).toMatchObject([{ dueOn: new Date("2027-02-18"), personId: nina.id }]);

    vi.useRealTimers();
  });

  it("is on the proof of whoever begins the new course before their company tells the others, who isn't told it", async () => {
    await writeOurTrainings(YORK);
    const world = await makeTeamsWorld();
    const trainingId = await setUp(world, YORK);
    const { nina } = world.people;

    const before = await world.db
      .update(tables.teamsTrainings)
      .set({ state: "ready" })
      .where(eq(tables.teamsTrainings.id, trainingId))
      .returning();

    const assignment = foundRow(
      await world.db
        .insert(tables.teamsAssignments)
        .values({ forEveryone: true, kind: "training", trainingId })
        .returning(),
    );

    const { id: workId } = foundRow(
      await world.db
        .insert(tables.teamsWorks)
        .values({ assignmentId: assignment.id, kind: "training", personId: nina.id, trainingId })
        .returning(),
    );

    await moveOurVersion(YORK);

    await db.transaction((tx) =>
      startWork(tx, {
        language: "en",
        now: new Date(),
        organizationId: world.organizationId,
        plannedMinutes: 30,
        workId,
      }),
    );

    const work = await world.db.query.teamsWorks.findFirst({ where: { id: workId } });

    expect(work?.trainingVersion).toBe((before[0]?.version ?? 0) + 1);

    await world.db
      .update(tables.teamsWorks)
      .set({ doneOn: new Date() })
      .where(eq(tables.teamsWorks.id, workId));

    await get(world, { capability: tellLawChange, sent: { trainingId } });

    await expect(
      world.db.$count(tables.teamsWorks, eq(tables.teamsWorks.kind, "news")),
    ).resolves.toBe(0);
  });
});

describe("a class of many", () => {
  it("is saved in as many writes as a class of two, so a big one never runs out of time", async () => {
    const world = await makeTeamsWorld();
    const { trainingId } = world.refunds;

    const count = async (people: number) => {
      const there = await world.db
        .insert(tables.teamsPeople)
        .values(
          Array.from({ length: people }, (_, index) => ({
            approvedAt: new Date(),
            name: `Nurse ${people}.${index}`,
          })),
        )
        .returning();

      const { result, statements } = await countDatabaseStatements(() =>
        get(world, {
          capability: recordTaught,
          sent: {
            at: "Recife",
            by: "Dana Reyes",
            day: "2026-04-07",
            personIds: there.map(({ id }) => id),
            trainingId,
          },
        }),
      );

      expect(result.done).toBe(people);

      return statements;
    };

    const [few, many] = [await count(2), await count(30)];

    expect(many).toBe(few);
  });
});
