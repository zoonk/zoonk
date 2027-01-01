import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { TRIAL } from "../_test-utils/school-contracts";
import { signInToSchool, signOutOfSchool } from "../_test-utils/sign-in";
import { inSchools } from "../access/in-schools";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { toCourseSubject } from "../classes/class-shape";
import { findOfficialSchools } from "../official-schools/find-official-schools";
import { toSchoolSearch } from "../official-schools/official-school";
import { findYearFor } from "../years/first-year";
import { AGREEMENT_VERSION } from "./agreement-version";
import { seeFirstDay } from "./first-day";
import { openSchool } from "./open-school";
import { acceptAgreement, seeAgreement } from "./school-agreement";
import { readSchoolSettings } from "./school-settings";
import { changeSchoolStart, openFirstYear, seeSchoolStart } from "./school-start";

async function listSchool({
  name = `Quill ${randomUUID().slice(0, 8)} School`,
  place = "US-OR",
  stages = ["K", "1", "2", "3"],
} = {}) {
  return db
    .insert(tables.officialSchools)
    .values({
      authority: "Test",
      isPublic: true,
      name,
      number: randomUUID(),
      place,
      searchName: toSchoolSearch(name, "Alder, OR"),
      stages,
      town: "Alder, OR",
    })
    .returning()
    .then(foundRow);
}

const time = { timeZone: "America/Los_Angeles" };

function pick(officialSchoolId: string, { apart = false, key = randomUUID() } = {}) {
  return openSchool({ ...time, apart, from: "list", key, officialSchoolId });
}

async function signInAsNew(name = "Dana Cole") {
  const user = await userFixture({ name });
  await signInToSchool(user);
  return user;
}

async function read(schoolId: string) {
  const start = await askSchool(seeSchoolStart, { schoolId });

  if (start.status !== "ready") {
    throw new Error(start.status);
  }

  return start.data;
}

/** Whether the first day of a new school with one class asks for a curriculum. */
async function asksCurriculum({
  place,
  subjectKey = "math",
}: {
  place: string;
  subjectKey?: string;
}) {
  const { schoolId, within } = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    confirmed: false,
    contract: TRIAL,
    place,
  });

  await within((client) => client.update(tables.classSubjects).set({ subjectKey }));
  const answer = await askSchool(seeFirstDay, { schoolId });

  return answer.status === "ready" ? answer.data.needsCurriculum : answer.status;
}

describe("opening a school", () => {
  beforeEach(async () => {
    await signInAsNew();
  });

  it("finds it by its name and town, then fills in what its country's list says", async () => {
    const listed = await listSchool({ name: "Zephyrine Hollow Elementary" });

    await expect(
      findOfficialSchools({ country: "US", typed: "zephyrine alder" }),
    ).resolves.toMatchObject([{ id: listed.id }]);

    await expect(
      findOfficialSchools({ country: "US", typed: "zephirine holow" }),
    ).resolves.toMatchObject([{ id: listed.id }]);

    await expect(
      findOfficialSchools({ country: "BR", typed: "zephyrine alder" }),
    ).resolves.toStrictEqual([]);

    await expect(findOfficialSchools({ country: "US", typed: "ze" })).resolves.toStrictEqual([]);

    const opened = await pick(listed.id);

    expect(opened).toMatchObject({ status: "opened" });

    const start = await read(opened.status === "opened" ? opened.schoolId : "");

    expect(start).toMatchObject({
      isDone: false,
      kind: "school",
      name: "Zephyrine Hollow Elementary",
      prepared: true,
      town: "Alder, OR",
    });

    expect(start.grades.map(({ key }) => key)).toStrictEqual(["K", "1", "2", "3"]);
  });

  it("opens one for two taps, as a practice space with its first person", async () => {
    const listed = await listSchool();
    const key = randomUUID();
    const [first, second] = await Promise.all([pick(listed.id, { key }), pick(listed.id, { key })]);

    expect(first).toStrictEqual(second);

    const schoolId = first.status === "opened" ? first.schoolId : "";
    const school = foundRow(await db.query.schools.findFirst({ where: { id: schoolId } }));

    expect(school).toMatchObject({ confirmedAt: null, officialSchoolId: listed.id });

    await expect(
      inSchools({ read: [schoolId] }, (client) =>
        client.query.schoolPeople.findMany({
          columns: { familyName: true, givenName: true },
          with: { roles: { columns: { reach: true, role: true } } },
        }),
      ),
    ).resolves.toStrictEqual([
      { familyName: "Cole", givenName: "Dana", roles: [{ reach: "school", role: "principal" }] },
    ]);
  });

  it("goes back to the school they opened, from another tab or another day", async () => {
    const listed = await listSchool();
    const [one, other] = await Promise.all([pick(listed.id), pick(listed.id)]);

    expect(other).toStrictEqual(one);
    await expect(pick(listed.id)).resolves.toStrictEqual(one);
  });

  it("asks for a curriculum only where no class follows one or learns a language", async () => {
    await expect(asksCurriculum({ place: "BR" })).resolves.toBe(false);
    await expect(asksCurriculum({ place: "PT" })).resolves.toBe(true);

    await expect(
      asksCurriculum({ place: "PT", subjectKey: toCourseSubject(randomUUID()) }),
    ).resolves.toBe(false);
  });

  it("offers the second person to ask the first, and their own only while nobody is confirmed", async () => {
    const listed = await listSchool();
    const first = await pick(listed.id);
    const schoolId = first.status === "opened" ? first.schoolId : "";

    await signInAsNew("Paul Reed");

    await expect(pick(listed.id)).resolves.toStrictEqual({
      canOpenApart: true,
      isEmpty: false,
      name: listed.name,
      schoolId,
      status: "taken",
    });

    await expect(askSchool(seeSchoolStart, { schoolId })).resolves.toStrictEqual({
      status: "notFound",
    });

    await db
      .update(tables.schools)
      .set({ confirmedAt: new Date() })
      .where(eq(tables.schools.id, schoolId));

    await expect(pick(listed.id, { apart: true })).resolves.toMatchObject({
      canOpenApart: false,
      status: "taken",
    });
  });

  it("lets one of two opening it at the same moment know about the other", async () => {
    const listed = await listSchool();
    const first = await pick(listed.id);
    await signInAsNew("Paul Reed");
    const second = await pick(listed.id, { apart: true });

    expect([first.status, second.status]).toStrictEqual(["opened", "opened"]);
  });

  it("works for any country, and for a teacher alone", async () => {
    const typed = await openSchool({
      ...time,
      from: "typed",
      key: randomUUID(),
      name: "Tidewater School",
      place: "FJ",
      town: "Suva",
    });

    await expect(read(typed.status === "opened" ? typed.schoolId : "")).resolves.toMatchObject({
      curricula: [],
      place: "FJ",
      prepared: false,
      town: "Suva",
    });

    const alone = await openSchool({
      ...time,
      from: "alone",
      key: randomUUID(),
      name: "Teresa’s classes",
      place: "PT",
    });

    await expect(read(alone.status === "opened" ? alone.schoolId : "")).resolves.toMatchObject({
      kind: "solo",
    });
  });

  it("refuses a made-up country or clock, and someone signed out", async () => {
    const typed = { from: "typed", key: randomUUID(), name: "Tidewater", town: "Suva" } as const;

    await expect(openSchool({ ...typed, ...time, place: "QQ" })).resolves.toStrictEqual({
      status: "invalid",
    });

    await expect(
      openSchool({ ...typed, place: "FJ", timeZone: "Mars/One" }),
    ).resolves.toStrictEqual({ status: "invalid" });

    await expect(pick(randomUUID())).resolves.toStrictEqual({ status: "notFound" });

    signOutOfSchool();

    await expect(openSchool({ ...typed, ...time, place: "FJ" })).resolves.toStrictEqual({
      status: "signedOut",
    });
  });
});

describe("how a school works, before its first day", () => {
  let schoolId: string;

  beforeEach(async () => {
    await signInAsNew();
    const listed = await listSchool({ place: "BR", stages: ["anos-finais"] });
    const opened = await pick(listed.id);
    schoolId = opened.status === "opened" ? opened.schoolId : "";
  });

  it("changes what only the school knows, and opens its year with it once", async () => {
    await expect(
      changeSchool(changeSchoolStart, {
        // Not the year running, nor the next one.
        dates: { ends: "2029-12-18", starts: "2029-02-08" },
        grades: { first: "1", last: "9" },
        schoolId,
        terms: 3,
        town: "Serra Clara, BA",
      }),
    ).resolves.toMatchObject({ status: "ready" });

    const taps = await Promise.all([
      changeSchool(openFirstYear, { schoolId }),
      changeSchool(openFirstYear, { schoolId }),
    ]);

    expect(taps.map(({ status }) => status)).toStrictEqual(["ready", "ready"]);

    const start = await read(schoolId);

    expect(start).toMatchObject({ isDone: true, terms: 3, town: "Serra Clara, BA" });
    expect([start.starts, start.ends]).toStrictEqual(["2029-02-08", "2029-12-18"]);
    expect(start.grades).toHaveLength(9);

    await expect(changeSchool(changeSchoolStart, { schoolId, terms: 2 })).resolves.toStrictEqual({
      reason: "yearIsOpen",
      status: "refused",
    });
  });

  it("refuses grades upside down", async () => {
    await expect(
      changeSchool(changeSchoolStart, { grades: { first: "9", last: "1" }, schoolId }),
    ).resolves.toStrictEqual({ reason: "grades", status: "refused" });
  });

  it("takes someone's yes to the agreement, which confirms nothing by itself", async () => {
    const yes = {
      acceptedAs: "Principal",
      name: "Dana Cole",
      schoolId,
      version: AGREEMENT_VERSION,
    } as const;

    await changeSchool(acceptAgreement, yes);
    await changeSchool(acceptAgreement, { ...yes, name: "Someone Else" });

    await expect(askSchool(seeAgreement, { schoolId })).resolves.toStrictEqual({
      data: { acceptedAs: "Principal", acceptedBy: "Dana Cole", state: "checking" },
      status: "ready",
    });

    const school = foundRow(await db.query.schools.findFirst({ where: { id: schoolId } }));

    expect(school.confirmedAt).toBeNull();
  });
});

describe("the year a school that joins is offered", () => {
  it.each([
    ["BR", "2026-12-01", "school", "2027-02-01"],
    ["BR", "2026-12-01", "solo", "2026-02-02"],
    ["BR", "2026-09-01", "school", "2026-02-02"],
    ["US", "2026-07-10", "school", "2026-08-24"],
  ] as const)("in %s on %s, for a %s, starts on %s", (place, day, kind, starts) => {
    const settings = readSchoolSettings({});

    expect(findYearFor({ day, kind, place, settings })?.starts).toBe(starts);
  });
});
