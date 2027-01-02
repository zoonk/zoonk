import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MONDAY, setEarlyMonday } from "../_test-utils/early-monday";
import { makeMathTeacher } from "../_test-utils/math-teacher";
import { ready } from "../_test-utils/test-school";
import { changeSchool } from "../access/run-school-capability";
import { getLibraryHome } from "../library/get-library";
import { getSubjectShelf } from "../library/get-subject-shelf";
import { getPlan } from "./get-plan";
import { getPlanList, listComingLessons } from "./get-plan-list";
import { getWeek } from "./get-week";
import { planOwnTopic, writePlanWords } from "./plan-own-topic";
import { removePlan, savePlans } from "./save-plan";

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

describe("a class's year", () => {
  beforeEach(() => setEarlyMonday());

  afterEach(() => vi.useRealTimers());

  it("names a topic in its teacher's own words wherever a plan is, and leaves the curriculum's order as it was", async () => {
    const { items, school } = await makeTrip();
    const classId = school.classId("6A");
    const list = await getPlanList({ classId });
    const week = await getWeek({ day: MONDAY, firstWeekday: 1 });
    const home = await getLibraryHome({ schoolId: school.schoolId });

    if (list.status !== "ready" || week.status !== "ready" || home.status !== "ready") {
      throw new Error("Expected the teacher's plans");
    }

    expect(list.data.coming.map(({ title }) => title)).toStrictEqual(["Trip to the river"]);

    const [next] = await listComingLessons({ classId });

    expect(next?.lesson).toMatchObject({ isWritten: false, title: "Trip to the river" });
    expect(week.data.classes[0]?.title).toBe("Trip to the river");
    // Monday is taken, and what the curriculum asks first is still what comes next.
    expect(home.data.next.map(({ item }) => item.id)).toStrictEqual([items.first]);
    expect(home.data.next[0]?.time?.day).not.toBe(MONDAY);
  });

  it("keeps such a topic in the diary once it was taught", async () => {
    const { school, teach } = await makeTrip();

    await ready(teach(MONDAY));

    const list = await getPlanList({ classId: school.classId("6A") });

    expect(list.status === "ready" && list.data.past.map(({ title }) => title)).toStrictEqual([
      "Trip to the river",
    ]);
  });

  it("plans it once when it's sent twice, and never over another plan or on a day without class", async () => {
    const { plan, sessionId } = await makeTrip();

    await expect(plan(MONDAY)).resolves.toMatchObject({ data: { sessionId } });

    await expect(plan(MONDAY, "Museum")).resolves.toStrictEqual({
      reason: "taken",
      status: "refused",
    });

    await expect(plan(TUESDAY)).resolves.toStrictEqual({ reason: "notThere", status: "refused" });
  });

  it("comes back whole when it's taken off its day and put back", async () => {
    const { classSubjectId, plan, sessionId } = await makeTrip();

    await ready(changeSchool(writePlanWords, { revision: 0, sessionId, words: "Leave at 9:10." }));

    const before = await getPlan({ sessionId });
    const itemId = before.status === "ready" ? before.data.item.id : "";
    await ready(changeSchool(removePlan, { itemId, sessionId }));

    // Another topic in its place never shows what was written for this one.
    await ready(plan(MONDAY, "Museum"));
    const other = await getPlan({ sessionId });
    const otherId = other.status === "ready" ? other.data.item.id : "";

    expect(other).toMatchObject({ data: { seen: { words: "" } } });

    await ready(changeSchool(removePlan, { itemId: otherId, sessionId }));

    await ready(
      changeSchool(savePlans, {
        classSubjectId,
        gradeKey: null,
        plans: [{ day: MONDAY, itemId, planId: null, slot: 1 }],
      }),
    );

    await expect(getPlan({ sessionId })).resolves.toMatchObject({
      data: { item: { title: "Trip to the river" }, seen: { words: "Leave at 9:10." } },
    });
  });

  it("keeps what the teacher wrote for it, and a page left open never writes over it", async () => {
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

  it("says what's written and what the class had, and opens its plan from the class", async () => {
    const { items, planOne, school, teach } = await makeMathTeacher();
    const sessionId = await planOne(MONDAY);

    await ready(teach(MONDAY));

    const shelf = await getSubjectShelf({
      isForGrownUps: false,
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
