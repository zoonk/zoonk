import { eq, tables } from "@zoonk/db";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WEDNESDAY, makeMathTeacher } from "../_test-utils/math-teacher";
import { makeSchoolWorld } from "../_test-utils/school-world";
import { startCase } from "../absences/hold-absence";
import { changeSchool } from "../access/run-school-capability";
import { workInSchool } from "../access/work-in-school";
import { writeToTeacher } from "../messages/write-to-teacher";
import { answerSchoolQuery } from "./ask-school-question";
import { type SchoolQuery } from "./school-query";

/** Monday, September 14, before school. */
const EARLY_MONDAY = new Date("2026-09-14T11:00:00Z");
const MONDAY = "2026-09-14";
const FRIDAY = "2026-09-18";
const LAST_FRIDAY = "2026-09-11";

const ANY: SchoolQuery = {
  by: "whole",
  classIds: [],
  gradeKeys: [],
  kind: "plans",
  point: null,
  subjectKeys: [],
  termKey: null,
  topic: null,
  when: null,
};

describe("a question about what's taught", () => {
  let made: Awaited<ReturnType<typeof makeMathTeacher>>;

  async function run(query: Partial<SchoolQuery>) {
    const answer = await answerSchoolQuery({
      language: "en",
      query: { ...ANY, ...query },
      schoolId: made.school.schoolId,
    });

    return answer.status === "ready" ? answer.data : answer.status;
  }

  beforeEach(async () => {
    vi.useFakeTimers({ now: EARLY_MONDAY, toFake: ["Date"] });
    made = await makeMathTeacher();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says what a class has planned, and the next day it has nothing", async () => {
    await made.plan(MONDAY);
    await made.plan(WEDNESDAY, made.items.second, null);

    await expect(run({ kind: "nextFree" })).resolves.toMatchObject({
      classNames: ["6A"],
      coming: [
        { plan: { day: MONDAY }, title: "Item 1" },
        { plan: { day: WEDNESDAY }, title: "Item 2" },
      ],
      free: [{ time: { day: FRIDAY } }],
      is: "plans",
      suggested: [{ item: { title: "Item 3" }, time: { day: FRIDAY } }],
    });
  });

  it("says whether a topic's lesson plan is there, being written or neither", async () => {
    const { second, third } = made.items;

    await expect(run({ kind: "topic", topic: "Item 1" })).resolves.toMatchObject({
      is: "topics",
      items: [{ subjectId: made.classSubjectId, title: "Item 1", wait: null }],
    });

    await expect(run({ kind: "topic", topic: "Item 3" })).resolves.toMatchObject({
      items: [{ id: third, wait: { kind: expect.not.stringContaining("writing") } }],
    });

    await made.plan(WEDNESDAY, second, null);

    await expect(run({ kind: "topic", topic: "Item 2" })).resolves.toMatchObject({
      items: [{ id: second }],
    });
  });

  it("finds no topic that says none of the words, and asks for none when none was said", async () => {
    await expect(run({ kind: "topic", topic: "volcanoes" })).resolves.toMatchObject({ items: [] });
    await expect(run({ kind: "topic" })).resolves.toBe("notFound");
  });

  it("counts who is away with nobody saying why, for the office and not for a teacher", async () => {
    const { school } = made;

    const personId = school.personId(["Ava", "Moss"]);
    const away = startCase([{ at: EARLY_MONDAY, personId: null, step: "away" }]);

    // Friday's, which nobody asked about in time, is no absence of today's.
    await school.within((db) =>
      db
        .insert(tables.absences)
        .values([MONDAY, LAST_FRIDAY].map((day) => ({ day: parseIsoDay(day), personId, ...away }))),
    );

    await expect(run({ kind: "unexplained" })).resolves.toBe("notFound");

    await school.signIn();

    const values = async (query: Partial<SchoolQuery>) => {
      const answer = await run({ kind: "unexplained", ...query });
      return typeof answer !== "string" && answer.is === "answer" ? answer.parts[0]?.value : answer;
    };

    await expect(values({})).resolves.toBe(1);
    await expect(values({ gradeKeys: ["7"] })).resolves.toBe(0);
    await expect(values({ kind: "familiesWaiting" })).resolves.toBe(0);
  });

  it("counts a mother who wrote to two teachers as one family", async () => {
    const world = await makeSchoolWorld();
    const { personId, schoolId } = world.home;

    for (const teacher of ["homeroom", "mathTeacher"] as const) {
      const sent = { personId, teacherId: world.staffId(teacher), words: "Is the trip on Friday?" };

      // oxlint-disable-next-line no-await-in-loop -- One message after the other.
      await expect(
        world.as("mother", () => changeSchool(writeToTeacher, sent)),
      ).resolves.toMatchObject({ status: "ready" });
    }

    await workInSchool(schoolId, ({ db }) =>
      db
        .update(tables.schoolMessages)
        .set({ createdAt: parseIsoDay(LAST_FRIDAY) })
        .where(eq(tables.schoolMessages.fromFamily, true)),
    );

    const query = { ...ANY, kind: "familiesWaiting" } as const;

    await expect(
      world.as("principal", () => answerSchoolQuery({ language: "en", query, schoolId })),
    ).resolves.toMatchObject({ data: { parts: [{ value: 1 }] } });
  });

  it("tells nobody of a class that isn't theirs", async () => {
    const other = await makeMathTeacher();

    await expect(run({ classIds: [other.school.classId("6A")] })).resolves.toBe("notFound");
  });
});
