import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeMathTeacher } from "../_test-utils/math-teacher";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { sayHowItWent } from "../day/say-how-it-went";
import { getLibraryHome } from "../library/get-library";
import { getSubjectShelf } from "../library/get-subject-shelf";
import { getPlan } from "./get-plan";
import { getPlanList } from "./get-plan-list";
import { getWeek } from "./get-week";
import { planOwnTopic, writePlanWords } from "./plan-own-topic";

/** Monday, September 14, before school. */
const EARLY_MONDAY = new Date("2026-09-14T11:00:00Z");
const MONDAY = "2026-09-14";
const TUESDAY = "2026-09-15";

async function makeTrip() {
  const made = await makeMathTeacher();

  const plan = (day: string, title = "Trip to the river") =>
    changeSchool(planOwnTopic, {
      classSubjectId: made.classSubjectId,
      day,
      gradeKey: null,
      slot: 1,
      title,
    });

  return { ...made, plan, sessionId: (await ready(plan(MONDAY))).sessionId };
}

describe("a class planned in its teacher's own words", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: EARLY_MONDAY, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("has its name wherever a plan does, and leaves the curriculum's order as it was", async () => {
    const { items, school } = await makeTrip();
    const classId = school.classId("6A");
    const list = await getPlanList({ classId });
    const week = await getWeek({ day: MONDAY, firstWeekday: 1 });
    const home = await getLibraryHome({ schoolId: school.schoolId });

    if (list.status !== "ready" || week.status !== "ready" || home.status !== "ready") {
      throw new Error("Expected the teacher's plans");
    }

    expect(list.data.coming.map(({ title }) => title)).toStrictEqual(["Trip to the river"]);
    expect(week.data.classes[0]?.title).toBe("Trip to the river");
    // Monday is taken, and what the curriculum asks first is still what comes next.
    expect(home.data.next.map(({ item }) => item.id)).toStrictEqual([items.first]);
    expect(home.data.next[0]?.time?.day).not.toBe(MONDAY);
  });

  it("stays in the diary as what was taught", async () => {
    const { classSubjectId, school } = await makeTrip();

    await ready(
      changeSchool(sayHowItWent, {
        classSubjectId,
        day: MONDAY,
        isFinished: true,
        note: "",
        slot: 1,
        state: "taught",
      }),
    );

    const list = await getPlanList({ classId: school.classId("6A") });

    expect(list.status === "ready" && list.data.past.map(({ title }) => title)).toStrictEqual([
      "Trip to the river",
    ]);
  });

  it("is planned once when it's sent twice, and never over another plan or on a day without class", async () => {
    const { plan, sessionId } = await makeTrip();

    await expect(plan(MONDAY)).resolves.toMatchObject({ data: { sessionId } });

    await expect(plan(MONDAY, "Museum")).resolves.toStrictEqual({
      reason: "taken",
      status: "refused",
    });

    await expect(plan(TUESDAY)).resolves.toStrictEqual({ reason: "notThere", status: "refused" });
  });

  it("keeps what its teacher wrote, and a page left open never writes over it", async () => {
    const { sessionId } = await makeTrip();

    const write = (words: string, revision: number) =>
      changeSchool(writePlanWords, { revision, sessionId, words });

    const { revision } = await ready(write("Leave at 9:10.", 0));

    await expect(write("Leave at 10.", 0)).resolves.toMatchObject({ reason: "changedElsewhere" });

    const plan = await getPlan({ sessionId });

    expect(plan.status === "ready" && plan.data.seen).toMatchObject({
      revision,
      words: "Leave at 9:10.",
    });
  });
});

describe("a subject's year", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: EARLY_MONDAY, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says what's written and what the class had, and opens its plan from the class", async () => {
    const { classSubjectId, items, planOne, school } = await makeMathTeacher();
    const sessionId = await planOne(MONDAY);

    await ready(
      changeSchool(sayHowItWent, {
        classSubjectId,
        day: MONDAY,
        isFinished: true,
        note: "",
        slot: 1,
        state: "taught",
      }),
    );

    const shelf = await getSubjectShelf({
      place: "US-TX",
      schoolId: school.schoolId,
      subject: "math",
    });

    const list = await getPlanList({ classId: school.classId("6A") });

    if (shelf.status !== "ready" || list.status !== "ready") {
      throw new Error("Expected the year");
    }

    expect(shelf.data.gradeKey).toBe("6");

    expect(
      shelf.data.units.flatMap((unit) =>
        unit.items.map(({ id, isTaught, isWritten }) => [id, isTaught, isWritten]),
      ),
    ).toStrictEqual([
      [items.first, true, true],
      [items.second, false, false],
      [items.third, false, false],
    ]);

    expect(
      list.data.year.flatMap(({ units }) =>
        units.flatMap((unit) => unit.items.map((item) => [item.isTaught, item.sessionId])),
      ),
    ).toStrictEqual([
      [true, sessionId],
      [false, null],
      [false, null],
    ]);
  });
});
