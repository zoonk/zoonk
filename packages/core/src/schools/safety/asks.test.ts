import { type Filter, matching, tables } from "@zoonk/db";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { type SchoolWorld, makeSchoolWorld } from "../_test-utils/school-world";
import { setSettings } from "../_test-utils/set-settings";
import { signInToSchool } from "../_test-utils/sign-in";
import {
  askSchool,
  changeSchool,
  openSchoolRecord,
  runSchoolCapability,
} from "../access/run-school-capability";
import { seeFirstDay } from "../schools/first-day";
import { ASKED, WROTE } from "./ask-reasons";
import { askForPerson, goToStudent, sayWeTalked, seeTalk } from "./asks";
import { readHelperAddress } from "./helper-address";
import { changeHelpers } from "./helper-settings";
import { reportWords } from "./open-asks";
import { countAsks, seeAsks } from "./see-asks";
import { planHelpersToTell, takeHelpersToTell } from "./tell-helpers";

let world: SchoolWorld;

const ask = () =>
  world.as("student", () => changeSchool(askForPerson, { personId: world.home.personId }));

const talk = () =>
  world.as("student", async () => {
    const outcome = await runSchoolCapability({
      capability: seeTalk,
      sent: { personId: world.home.personId },
    });

    return outcome.status === "ready" ? seeTalk.output.parse(outcome.data) : null;
  });

const waitingFor = (persona: "counselor" | "principal") =>
  world.as(persona, async () => {
    const outcome = await runSchoolCapability({
      capability: countAsks,
      sent: { schoolId: world.home.schoolId },
    });

    return outcome.status === "ready" ? countAsks.output.parse(outcome.data).waiting : null;
  });

/** Moves the ask back, as if it had been waiting that long. */
const letPass = (minutes: number) =>
  world.within(async (client) => {
    const past = new Date(Date.now() - minutes * MS_PER_MINUTE);

    await client
      .update(tables.concerns)
      .set({ createdAt: past })
      .where(matching.concerns({ closedAt: { isNull: true } }));

    await client.update(tables.schoolDues).set({ dueAt: past });
  });

/** What our API does each minute. */
async function tell() {
  const now = new Date();
  const taken = await takeHelpersToTell(now);
  const own = taken.filter(({ schoolId }) => schoolId === world.home.schoolId);
  const told = await Promise.all(own.map((work) => planHelpersToTell({ now, work })));
  return told.flat().map(({ personId }) => personId);
}

describe("a student who asks for a person", () => {
  let counselor: string;
  let principal: string;

  const nameHelpers = (...ids: string[]) =>
    world.as("principal", () =>
      changeSchool(changeHelpers, {
        helpers: ids.map((personId) => ({
          personId,
          place: personId === counselor ? "Room 12" : "",
        })),
        minutes: 10,
        schoolId: world.home.schoolId,
      }),
    );

  beforeAll(async () => {
    world = await makeSchoolWorld();
    counselor = world.staffId("counselor");
    principal = world.staffId("principal");

    // The counselor first: 7:50, and they aren't in yet.
    await nameHelpers(counselor, principal);
  });

  beforeEach(async () => {
    await world.within(async (client) => {
      await client.delete(tables.concerns);
      await client.delete(tables.schoolDues);
    });

    return forbidAi();
  });

  it("reaches the first person at once, and the next one when nobody goes", async () => {
    await expect(talk()).resolves.toMatchObject({
      asked: null,
      helpers: [{ name: "Carl Yoon", place: "Room 12" }, { personId: principal }],
      lines: [{ phone: "988" }],
    });

    await Promise.all([ask(), ask()]);

    await expect(tell()).resolves.toStrictEqual([counselor]);
    await expect(tell()).resolves.toStrictEqual([]);

    await expect(talk()).resolves.toMatchObject({
      asked: { comingId: null, knownIds: [counselor] },
    });

    await expect(waitingFor("counselor")).resolves.toBe(1);
    await expect(waitingFor("principal")).resolves.toBe(0);

    await letPass(10);

    await expect(tell()).resolves.toStrictEqual([principal]);
    await expect(talk()).resolves.toMatchObject({ asked: { knownIds: [counselor, principal] } });
    await expect(waitingFor("principal")).resolves.toBe(1);
  });

  it("reaches whom the student picked first, and the school's first one after", async () => {
    await world.as("student", () =>
      changeSchool(askForPerson, { helperId: principal, personId: world.home.personId }),
    );

    await expect(tell()).resolves.toStrictEqual([principal]);
    await expect(waitingFor("counselor")).resolves.toBe(0);
    await expect(talk()).resolves.toMatchObject({ asked: { knownIds: [principal] } });

    await letPass(10);

    await expect(tell()).resolves.toStrictEqual([counselor]);
    await expect(talk()).resolves.toMatchObject({ asked: { knownIds: [principal, counselor] } });
  });

  it("still reaches somebody when whom they picked doesn't answer anymore", async () => {
    await world.as("student", () =>
      changeSchool(askForPerson, {
        helperId: world.staffId("homeroom"),
        personId: world.home.personId,
      }),
    );

    await expect(tell()).resolves.toStrictEqual([counselor]);
  });

  it("shows the next person by the clock alone, when our messages never ran", async () => {
    await ask();
    await letPass(11);

    await expect(waitingFor("principal")).resolves.toBe(1);
  });

  it("stays open until someone writes that they talked, and can open again", async () => {
    const { personId, schoolId } = world.home;
    await ask();
    await tell();

    await world.as("principal", () => changeSchool(goToStudent, { personId }));

    await expect(talk()).resolves.toMatchObject({ asked: { comingId: principal } });

    await letPass(30);

    await expect(tell()).resolves.toStrictEqual([]);

    const seen = await world.as("principal", () => openSchoolRecord(seeAsks, { schoolId }));

    expect(seen).toMatchObject({
      data: { asks: [{ className: "6A", going: { isMe: true }, name: "Ava Moss", why: ASKED }] },
    });

    const askIds = seen.status === "ready" ? seen.data.asks.map(({ id }) => id) : [];

    await world.as("principal", () =>
      changeSchool(sayWeTalked, { askIds, personId, talked: true }),
    );

    await expect(talk()).resolves.toMatchObject({ asked: null });
    await expect(world.within((client) => client.$count(tables.schoolDues))).resolves.toBe(0);

    await world.as("principal", () =>
      changeSchool(sayWeTalked, { askIds, personId, talked: false }),
    );

    await expect(talk()).resolves.toMatchObject({ asked: { comingId: principal } });
  });

  it("moves on at once when whoever was coming is replaced", async () => {
    const office = world.staffId("office");
    await ask();
    await tell();

    await world.as("counselor", () => changeSchool(goToStudent, { personId: world.home.personId }));

    await expect(talk()).resolves.toMatchObject({ asked: { comingId: counselor } });

    await nameHelpers(office, principal);

    await expect(talk()).resolves.toMatchObject({ asked: { comingId: null, knownIds: [office] } });
    await expect(tell()).resolves.toStrictEqual([office]);

    await nameHelpers(counselor, principal);
  });

  it("is never ended by an id sent for another student", async () => {
    await ask();

    const [concern] = (await world.within((client) => client.query.concerns.findMany())) ?? [];

    await world.as("principal", () =>
      changeSchool(sayWeTalked, {
        askIds: [concern?.id ?? ""],
        personId: world.homeElsewhere.personId,
        talked: true,
      }),
    );

    await expect(talk()).resolves.toMatchObject({ asked: { comingId: null } });
    await expect(world.within((client) => client.$count(tables.schoolDues))).resolves.toBe(1);
  });

  it("is seen by nobody else, in no list and no history, whatever their role", async () => {
    await ask();
    await world.as("counselor", () => openSchoolRecord(seeAsks, { schoolId: world.home.schoolId }));

    const rows = await world.within((client) =>
      client.query.schoolHistories.findMany({
        where: { OR: [{ area: "asks" }, { personId: world.home.personId }] },
      }),
    );

    // The student's own press is written nowhere. The opening is, in an area only the two of them have.
    expect(rows?.map(({ area, capability }) => [area, capability])).toContainEqual([
      "asks",
      "seeAsks",
    ]);

    expect(rows?.some(({ capability }) => capability === "askForPerson")).toBe(false);

    const { schoolId } = world.home;

    const others = await Promise.all(
      (["coordinator", "homeroom", "mathTeacher", "office", "townOffice", "mother"] as const).map(
        (persona) =>
          world.as(persona, () =>
            runSchoolCapability({ capability: seeAsks, sent: { schoolId } }).then(
              ({ status }) => status,
            ),
          ),
      ),
    );

    expect(new Set(others)).toStrictEqual(new Set(["notFound"]));
  });

  it("works the same for words a model thought a person should read", async () => {
    const { personId, schoolId } = world.home;
    const words = "Nobody would notice if I was gone.";

    // Flagged twice, as when the same text is handed in again, it's read once.
    for (const said of [words, words, "I can't go home."]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, on the same concern.
      await world.within((client) =>
        reportWords({ db: client, now: new Date(), personId, words: said }),
      );
    }

    await expect(tell()).resolves.toStrictEqual([counselor]);
    // The student asked nobody, so their page says nothing about it.
    await expect(talk()).resolves.toMatchObject({ asked: null });

    await expect(
      world.as("counselor", () => openSchoolRecord(seeAsks, { schoolId })),
    ).resolves.toMatchObject({
      data: { asks: [{ why: WROTE, words: [words, "I can't go home."] }] },
    });

    const rows = await world.within((client) => client.query.concerns.findMany());

    // Whoever has the database alone reads nothing.
    expect(JSON.stringify(rows)).not.toMatch(/notice|home/u);
  });

  it("writes to the address they sign in with, and tells our log no name", async () => {
    await ask();
    const now = new Date();
    const [work] = await takeHelpersToTell(now);
    const told = work ? await planHelpersToTell({ now, work }) : [];

    expect(JSON.stringify(told)).not.toMatch(/Ava|Moss|Carl/u);

    await expect(
      readHelperAddress({ personId: counselor, schoolId: world.home.schoolId }),
    ).resolves.toMatchObject({
      email: world.accounts.counselor.email,
      school: "Riverside Middle School",
    });
  });
});

describe("who answers", () => {
  it("is named only by someone who just proved it's them", async () => {
    const { schoolId } = world.home;

    const helpers = (["counselor", "principal"] as const).map((persona) => ({
      personId: world.staffId(persona),
      place: "",
    }));

    await signInToSchool(world.accounts.principal);

    await expect(
      changeSchool(changeHelpers, { helpers, minutes: 10, schoolId }),
    ).resolves.toStrictEqual({ status: "secondStepNeeded" });
  });

  it("asks for someone else once one of them stops working there, and the others answer meanwhile", async () => {
    const { schoolId } = world.home;

    const readGone = () =>
      world.as("principal", async () => {
        const answer = await askSchool(seeFirstDay, { schoolId });
        return answer.status === "ready" ? answer.data.needsHelperFor : "refused";
      });

    await expect(readGone()).resolves.toBeNull();

    const roles = { personId: world.staffId("counselor") } satisfies Filter<"schoolRoles">;

    await world.within((client) =>
      client
        .update(tables.schoolRoles)
        .set({ endsAt: new Date() })
        .where(matching.schoolRoles(roles)),
    );

    await expect(readGone()).resolves.toBeTruthy();

    await ask();

    await expect(talk()).resolves.toMatchObject({ asked: { knownIds: [expect.any(String)] } });
    await expect(waitingFor("principal")).resolves.toBe(1);

    await world.within((client) =>
      client.update(tables.schoolRoles).set({ endsAt: null }).where(matching.schoolRoles(roles)),
    );
  });

  it("is always two people who work there, or no student gets in", async () => {
    const { schoolId } = world.home;
    const one = { personId: world.staffId("counselor"), place: "" };

    const change = (helpers: { personId: string; place: string }[]) =>
      world.as("principal", () => changeSchool(changeHelpers, { helpers, minutes: 10, schoolId }));

    await expect(change([one])).resolves.toStrictEqual({ reason: "needsTwo", status: "refused" });
    await expect(change([one, one])).resolves.toStrictEqual({ reason: "twice", status: "refused" });

    await expect(
      change([one, { personId: world.home.personId, place: "" }]),
    ).resolves.toStrictEqual({ reason: "notHere", status: "refused" });

    await setSettings(schoolId, { helpers: [one.personId] });

    await expect(ask()).resolves.toStrictEqual({ status: "notFound" });
  });
});
