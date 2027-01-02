import { randomUUID } from "node:crypto";
import { type ResultTally, db, eq, tables } from "@zoonk/db";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { signInToSchool } from "../_test-utils/sign-in";
import { ready } from "../_test-utils/test-school";
import { wheelQuestion } from "../_test-utils/wheel-question";
import { withinSchool } from "../_test-utils/within-school";
import { askSchool } from "../access/run-school-capability";
import { recordSecondStep } from "../access/second-step";
import { writeSchool } from "../seed/write-school";
import { FIRST_VERSION, type GivenQuestion } from "../work/assignment-content";
import { toJson } from "../work/to-json";
import { takeTownResults } from "./export-town";
import { seeTownResults } from "./see-town";
import { seeTownSquare } from "./see-town-square";
import { EVERY_DAY } from "./town-source";

const NOW = new Date("2026-10-14T15:00:00Z");
const THIS_MONTH = new Date("2026-10-01");
const LAST_MONTH = new Date("2026-09-01");
const MONTHS_AGO = new Date("2026-06-01");
const MATH = { gradeKey: "6", subjectKey: "math" };

const shared = {
  classes: [],
  confirmed: true,
  place: "US-TX",
  timeZone: "America/Chicago",
  year: 2026,
};

type Counts = Partial<ResultTally> & Pick<ResultTally, "asked" | "right" | "students">;

const writeTallies = (schoolId: string, rows: readonly Counts[]) =>
  withinSchool(schoolId, async (client) => {
    await client
      .insert(tables.resultTallies)
      .values(rows.map((row) => ({ ...MATH, about: "whole" as const, ...row })));
  });

/** A test a school took: ten students, as many of them right on each question. */
const countRound = (roundTestId: string, questions: readonly GivenQuestion[], right: number) => [
  { asked: questions.length * 10, right: questions.length * right, roundTestId, students: 10 },
  ...questions.map(({ id }) => ({
    about: "question" as const,
    aboutKey: id,
    asked: 10,
    right,
    roundTestId,
    students: 10,
  })),
];

/** One town with its office, the principal of its first school, and as many schools as it's asked for. */
async function makeTown({
  name,
  office,
  schools,
}: {
  name: string;
  office: string;
  schools: readonly string[];
}) {
  const key = randomUUID();
  const principal = await userFixture({ name: "Paula Nadar" });

  const townId = await writeSchool({
    ...shared,
    key,
    kind: "network",
    name,
    staff: [
      { email: office, name: ["Tess", "Moreau"], place: { network: true }, role: "townOffice" },
    ],
  });

  const ids = await Promise.all(
    schools.map((school, index) =>
      writeSchool({
        ...shared,
        key: `${key}-${school}`,
        name: school,
        parentKey: key,
        staff:
          index === 0
            ? [{ email: principal.email, name: ["Paula", "Nadar"], role: "principal" }]
            : [],
      }),
    ),
  );

  return { ids, principal, townId };
}

const giveRound = (
  townId: string,
  {
    beforeId = null,
    lastDay,
    questions,
    title,
  }: {
    beforeId?: string | null;
    lastDay: string;
    questions: readonly GivenQuestion[];
    title: string;
  },
) =>
  withinSchool(townId, async (client) => {
    const [roundId, testId] = [randomUUID(), randomUUID()];
    const order = questions.map(({ id }) => ({ choices: [0, 1, 2], questionId: id }));

    await client
      .insert(tables.testRounds)
      .values({
        beforeId,
        firstDay: new Date(lastDay),
        givenAt: NOW,
        id: roundId,
        lastDay: new Date(lastDay),
        title,
      });

    await client
      .insert(tables.roundTests)
      .values({
        ...MATH,
        content: toJson({ questions, versions: { [FIRST_VERSION]: order } }),
        id: testId,
        roundId,
      });

    return { roundId, testId };
  });

describe("a town's results", () => {
  let town: Awaited<ReturnType<typeof makeTown>>;
  let other: Awaited<ReturnType<typeof makeTown>>;
  let office: Awaited<ReturnType<typeof userFixture>>;
  let skillId: string;

  beforeAll(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    office = await userFixture({ name: "Tess Moreau" });
    skillId = (await skillFixture()).id;

    // The same person works for both.
    town = await makeTown({
      name: "Alder Creek",
      office: office.email,
      schools: ["Cedar", "Birch", "Aspen", "Dogwood"],
    });

    other = await makeTown({ name: "Bay Point", office: office.email, schools: ["Elm"] });
    const [cedar = "", birch = "", aspen = "", dogwood = ""] = town.ids;

    await writeTallies(cedar, [
      { asked: 100, month: THIS_MONTH, right: 80, students: 20 },
      { asked: 100, month: LAST_MONTH, right: 60, students: 25 },
      { asked: 100, month: MONTHS_AGO, right: 50, students: 25 },
      { about: "skill", aboutKey: skillId, asked: 50, month: THIS_MONTH, right: 20, students: 20 },
    ]);

    await writeTallies(birch, [
      { asked: 100, month: THIS_MONTH, right: 40, students: 12 },
      { about: "skill", aboutKey: skillId, asked: 40, month: THIS_MONTH, right: 10, students: 12 },
    ]);

    // Three in each month are three children, however many months are added up.
    await writeTallies(aspen, [
      { asked: 10, month: THIS_MONTH, right: 1, students: 3 },
      { asked: 10, month: LAST_MONTH, right: 1, students: 3 },
      { about: "skill", aboutKey: skillId, asked: 10, month: THIS_MONTH, right: 1, students: 3 },
    ]);

    await writeTallies(dogwood, [{ asked: 100, month: THIS_MONTH, right: 90, students: 30 }]);

    const [elm = ""] = other.ids;
    await writeTallies(elm, [{ asked: 100, month: THIS_MONTH, right: 11, students: 40 }]);
  });

  beforeEach(async () => {
    vi.useFakeTimers({ now: NOW, toFake: ["Date"] });
    const sessionId = await signInToSchool(office);
    await recordSecondStep({ sessionId, userId: office.id });
  });

  const everyDay = () => ({ schoolId: town.townId, source: EVERY_DAY });

  const seeSquare = (more: { insideId?: string | null; source?: string } = {}) =>
    ready(askSchool(seeTownSquare, { ...everyDay(), ...MATH, insideId: null, ...more }));

  const seeOne = async (insideId: string) => {
    const { cells } = await ready(askSchool(seeTownResults, { ...everyDay(), insideId }));
    return cells.map(({ share }) => share);
  };

  it("shows each school by name, and hides the next smallest when it would give a small one away", async () => {
    const { change, schools, share, skills } = await seeSquare();

    expect({ change, share }).toStrictEqual({ change: 20, share: 0.65 });

    expect(
      schools.map(({ change: moved, name, share: part }) => ({ change: moved, name, share: part })),
    ).toStrictEqual([
      { change: null, name: "Aspen", share: null },
      { change: null, name: "Birch", share: null },
      { change: 20, name: "Cedar", share: 0.7 },
      { change: null, name: "Dogwood", share: 0.9 },
    ]);

    expect(skills).toMatchObject([{ change: null, share: 0.31, skillId }]);
  });

  it("opens a school that's shown, and says a hidden one isn't there", async () => {
    const [cedar = "", birch = "", aspen = ""] = town.ids;

    await expect(seeSquare({ insideId: cedar })).resolves.toMatchObject({
      school: { name: "Cedar" },
      schools: [],
      share: 0.7,
      skills: [{ share: 0.4 }],
    });

    const hidden = await Promise.all(
      [birch, aspen, other.ids[0] ?? ""].map((insideId) =>
        askSchool(seeTownSquare, { ...everyDay(), ...MATH, insideId }),
      ),
    );

    expect(hidden).toStrictEqual(hidden.map(() => ({ data: null, status: "ready" })));
  });

  it("draws one school by itself, with no number where it would give a smaller one away", async () => {
    const [cedar = "", birch = ""] = town.ids;

    await expect(seeOne(cedar)).resolves.toStrictEqual([0.7]);
    await expect(seeOne(birch)).resolves.toStrictEqual([null]);
    await expect(seeOne(other.ids[0] ?? "")).resolves.toStrictEqual([]);
  });

  it("keeps two towns of one person apart, and is nobody's who works at one school of it", async () => {
    await expect(
      ready(askSchool(seeTownResults, { schoolId: other.townId, source: null })),
    ).resolves.toMatchObject({ cells: [{ share: 0.11 }], source: EVERY_DAY });

    await signInToSchool(town.principal);

    await expect(askSchool(seeTownResults, everyDay())).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("leaves out a school that left the town, old numbers too", async () => {
    const [cedar = ""] = town.ids;

    const move = (parentId: string | null) =>
      db.update(tables.schools).set({ parentId }).where(eq(tables.schools.id, cedar));

    await move(null);
    await signInToSchool(office);
    const { schools } = await seeSquare();
    await move(town.townId);

    expect(schools.map(({ name }) => name)).toStrictEqual(["Aspen", "Birch", "Dogwood"]);
  });

  it("says what moved from the questions two tests both asked, once the last day is over", async () => {
    const [cedar = "", birch = ""] = town.ids;
    const first = Array.from({ length: 3 }, () => wheelQuestion({ skillId }));

    const again = first.map((question) => ({
      ...question,
      id: randomUUID(),
      originalId: question.id,
    }));

    const easy = wheelQuestion({ right: 1, skillId });

    const june = await giveRound(town.townId, {
      lastDay: "2026-06-05",
      questions: first,
      title: "June test",
    });

    const october = await giveRound(town.townId, {
      beforeId: june.roundId,
      lastDay: "2026-10-13",
      questions: [...again, easy],
      title: "October test",
    });

    await giveRound(town.townId, {
      beforeId: october.roundId,
      lastDay: "2026-10-14",
      questions: again,
      title: "Still going",
    });

    await writeTallies(cedar, [
      ...countRound(june.testId, first, 5),
      ...countRound(october.testId, again, 6),
      // Everybody got the one nobody was asked in June, and it says nothing of what moved.
      {
        about: "question",
        aboutKey: easy.id,
        asked: 10,
        right: 10,
        roundTestId: october.testId,
        students: 10,
      },
    ]);

    await writeTallies(birch, countRound(october.testId, again, 8));

    const { rounds, source } = await ready(
      askSchool(seeTownResults, { schoolId: town.townId, source: null }),
    );

    expect({ rounds, source }).toStrictEqual({
      rounds: [
        { id: october.roundId, title: "October test" },
        { id: june.roundId, title: "June test" },
      ],
      source: october.roundId,
    });

    await expect(seeSquare({ source: october.roundId })).resolves.toMatchObject({
      change: 10,
      schools: [
        { change: null, name: "Birch", share: 0.8 },
        { change: 10, name: "Cedar", share: 0.6 },
      ],
      share: 0.7,
    });
  });

  it("says nothing of what moved from a handful, or since a test that some still take", async () => {
    const [cedar = "", birch = ""] = town.ids;
    const asked = Array.from({ length: 3 }, () => wheelQuestion({ skillId }));

    const [may, still] = await Promise.all(
      ["2026-05-05", "2026-10-14"].map((lastDay) =>
        giveRound(town.townId, { lastDay, questions: asked, title: lastDay }),
      ),
    );

    const [sinceMay, sinceStill] = await Promise.all(
      [may, still].map((before) =>
        giveRound(town.townId, {
          beforeId: before?.roundId,
          lastDay: "2026-05-20",
          questions: asked,
          title: "After",
        }),
      ),
    );

    // Ten took each, and one of them answered what both asked.
    const countOne = (roundTestId: string, right: number) => [
      { asked: 10, right: 5, roundTestId, students: 10 },
      ...asked.map(({ id }) => ({
        about: "question" as const,
        aboutKey: id,
        asked: 1,
        right,
        roundTestId,
        students: 1,
      })),
    ];

    await writeTallies(cedar, [
      ...countOne(may?.testId ?? "", 0),
      ...countOne(sinceMay?.testId ?? "", 1),
    ]);

    await writeTallies(birch, [
      ...countRound(still?.testId ?? "", asked, 1),
      ...countRound(sinceStill?.testId ?? "", asked, 9),
    ]);

    for (const [round, share] of [
      [sinceMay, 0.5],
      [sinceStill, 0.9],
    ] as const) {
      // oxlint-disable-next-line no-await-in-loop -- One reader, one request after another.
      await expect(seeSquare({ source: round?.roundId })).resolves.toMatchObject({
        change: null,
        schools: [{ change: null, share }],
        share,
      });
    }
  });

  it("takes the table out with small groups blank, and writes it down", async () => {
    const taken = await ready(takeTownResults({ ...everyDay(), language: "en", square: MATH }));

    const math = { grade: "Grade 6", subject: "Mathematics" };
    const blank = { ...math, change: null, right: null, students: null };

    expect(taken.results).toStrictEqual([
      { ...blank, school: "Aspen" },
      { ...blank, school: "Birch" },
      { ...math, change: 20, right: 0.7, school: "Cedar", students: 25 },
      { ...math, change: null, right: 0.9, school: "Dogwood", students: 30 },
    ]);

    await expect(
      withinSchool(town.townId, (client) =>
        client.query.schoolHistories.findMany({
          columns: { capability: true },
          where: { area: "results" },
        }),
      ),
    ).resolves.toStrictEqual([{ capability: "exportTownResults" }]);
  });

  it("keeps a month with nothing done in one square's table, where other grades did the subject", async () => {
    const [cedar = "", birch = ""] = town.ids;
    const use = { about: "use" as const, asked: 0, enrolled: 10, right: 0 };

    await writeTallies(cedar, [
      { ...use, done: 20, month: LAST_MONTH, students: 10 },
      { ...use, done: 0, month: THIS_MONTH, students: 0 },
    ]);

    await writeTallies(birch, [{ ...use, done: 5, gradeKey: "7", month: THIS_MONTH, students: 5 }]);

    const taken = await ready(takeTownResults({ ...everyDay(), language: "en", square: MATH }));

    expect(taken.use.map(({ month, share }) => [month.slice(0, 7), share])).toStrictEqual([
      ["2026-09", 1],
      ["2026-10", 0],
    ]);
  });

  it("asks for the second step before the table leaves", async () => {
    await signInToSchool(office);

    await expect(
      takeTownResults({ ...everyDay(), language: "en", square: null }),
    ).resolves.toStrictEqual({ status: "secondStepNeeded" });
  });
});
