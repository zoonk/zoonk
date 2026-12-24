import { randomUUID } from "node:crypto";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { writeItems, writePlan } from "../_test-utils/written-item";
import { changeSchool } from "../access/run-school-capability";
import { sayHowItWent } from "../day/say-how-it-went";
import { correctPlan } from "../library/store-unit";
import { answerNewerPlan, changePlan, undoPlanChange } from "./change-plan";
import { getPlan } from "./get-plan";
import { getWeek } from "./get-week";
import { getPlanNews } from "./plan-news";
import { answerPlan, sendPlans } from "./review-plans";
import { movePlan, removePlan, savePlans } from "./save-plan";

/** Monday, September 14, before school. */
const EARLY_MONDAY = new Date("2026-09-14T11:00:00Z");
const MONDAY = "2026-09-14";
const WEDNESDAY = "2026-09-16";
const FRIDAY = "2026-09-18";
const LAST_WEDNESDAY = "2026-09-09";
const THANKSGIVING = "2026-11-26";
const THANKSGIVING_WEEK = { from: "2026-11-23", until: "2026-11-29" };

const WEDNESDAYS = 3;
const THURSDAYS = 4;

const at = (day: number) => ({ day, ends: "09:50", starts: "09:00" });

async function setUp() {
  const teacher = await userFixture({ name: "Grace Lin" });
  const items = await writeItems();

  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] }],
    staff: [
      {
        email: teacher.email,
        name: ["Grace", "Lin"],
        place: { inClass: "6A", subject: "math" },
        role: "teacher",
      },
    ],
  });

  const classSubjectId = school.subjectId("6A", "math");

  await school.within((db) =>
    db.classSubject.update({
      data: {
        grades: [{ curriculum: items.curriculum, grade: "6" }],
        meets: [at(1), at(3), at(5)],
      },
      where: { id: classSubjectId },
    }),
  );

  const signInTeacher = () => signInToSchool(teacher);
  await signInTeacher();

  const plan = (day: string, itemId = items.first, planId: string | null = items.planId) =>
    changeSchool(savePlans, {
      classSubjectId,
      gradeKey: null,
      plans: [{ day, itemId, planId, slot: 1 }],
    });

  const planOne = async (day = WEDNESDAY) => {
    const saved = await plan(day);
    return saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "";
  };

  return { classSubjectId, items, plan, planOne, school, signInTeacher };
}

async function readPlan(sessionId: string) {
  const answer = await getPlan({ sessionId });

  if (answer.status !== "ready") {
    throw new Error(`Expected a plan, got ${answer.status}`);
  }

  return answer.data;
}

const THIS_WEEK = { from: MONDAY, until: "2026-09-20" };

async function readWeek(week: typeof THIS_WEEK) {
  const answer = await getWeek(week);

  if (answer.status !== "ready") {
    throw new Error(`Expected a week, got ${answer.status}`);
  }

  return answer.data;
}

async function changeWords(
  sessionId: string,
  { goal, revision }: { goal: string; revision: number },
) {
  const { content } = await readPlan(sessionId);

  if (!content) {
    throw new Error("Expected a written plan");
  }

  const { hasCheck, hasWorksheet, minutes, plan } = content;

  return changeSchool(changePlan, {
    content: { hasCheck, hasWorksheet, minutes, plan: { ...plan, goal } },
    revision,
    said: "Make it harder",
    sessionId,
  });
}

describe("a teacher's plans", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: EARLY_MONDAY, toFake: ["Date"] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("suggests the week in the curriculum's order, around what's planned and what was missed", async () => {
    const { classSubjectId, items, plan } = await setUp();
    await plan(WEDNESDAY, items.second, null);

    const shown = await readWeek(THIS_WEEK);

    expect(
      shown.classes.map(({ planned, time, title }) => [time.day, title, planned !== null]),
    ).toStrictEqual([
      [MONDAY, "Item 1", false],
      [WEDNESDAY, "Item 2", true],
      [FRIDAY, "Item 3", false],
    ]);

    // The class didn't happen on Monday, so what it missed waits, before anything new.
    await plan(MONDAY);
    vi.setSystemTime(new Date("2026-09-14T20:00:00Z"));

    await changeSchool(sayHowItWent, {
      classSubjectId,
      day: MONDAY,
      note: "",
      slot: 1,
      state: "skipped",
    });

    const after = await readWeek(THIS_WEEK);

    expect(after.classes.at(-1)?.title).toBe("Item 1");
    expect(after.progress).toStrictEqual([{ of: 3, taught: 0 }]);
  });

  it("suggests nothing on a holiday, and takes no plan there", async () => {
    const { classSubjectId, plan, school } = await setUp();

    await school.within((db) =>
      db.classSubject.update({
        data: { meets: [at(WEDNESDAYS), at(THURSDAYS)] },
        where: { id: classSubjectId },
      }),
    );

    const week = await readWeek(THANKSGIVING_WEEK);

    expect(week.classes.map(({ time }) => time.day)).toStrictEqual(["2026-11-25"]);
    await expect(plan(THANKSGIVING)).resolves.toMatchObject({ reason: "notThere" });
    await expect(plan(MONDAY)).resolves.toMatchObject({ reason: "notThere" });
  });

  it("never puts a plan over another, and planning the same twice is once", async () => {
    const { items, plan } = await setUp();
    const first = await plan(WEDNESDAY);

    await expect(plan(WEDNESDAY, items.second, null)).resolves.toMatchObject({ reason: "taken" });
    await expect(plan(WEDNESDAY)).resolves.toStrictEqual(first);
  });

  it("refuses a plan that isn't about what's being planned", async () => {
    const { items, plan } = await setUp();
    const other = await writeItems();

    await expect(plan(WEDNESDAY, items.second)).resolves.toMatchObject({ reason: "notThere" });

    await expect(plan(WEDNESDAY, randomUUID(), null)).resolves.toMatchObject({
      reason: "notThere",
    });

    await expect(plan(WEDNESDAY, items.first, other.planId)).resolves.toMatchObject({
      reason: "notThere",
    });
  });

  it("changes the school's own copy and never the one everybody has", async () => {
    const { items, planOne } = await setUp();
    const sessionId = await planOne();

    await changeWords(sessionId, { goal: "Our own goal", revision: 0 });

    const { changes, content, seen } = await readPlan(sessionId);

    expect(content?.plan.goal).toBe("Our own goal");
    expect(changes?.steps).toStrictEqual([null, null, null, null]);
    expect(seen).toMatchObject({ said: "Make it harder", undoes: true });

    const elsewhere = await setUp();
    const { signInTeacher } = elsewhere;
    await signInTeacher();

    expect(items.planId).not.toBe(elsewhere.items.planId);
  });

  it("asks when two tabs change one plan, and undo goes back", async () => {
    const { planOne } = await setUp();
    const sessionId = await planOne();

    await changeWords(sessionId, { goal: "From the first tab", revision: 0 });

    await expect(
      changeWords(sessionId, { goal: "From the second tab", revision: 0 }),
    ).resolves.toMatchObject({ reason: "changedElsewhere", status: "refused" });

    await changeSchool(undoPlanChange, { revision: 1, sessionId });

    const { content, seen } = await readPlan(sessionId);

    expect(content?.plan.goal).toBe("Say which of two folds is bigger.");
    expect(seen).toMatchObject({ revision: 2, undoes: false });
  });

  it("keeps what was planned when the shared one gets better, until its teacher takes the new one", async () => {
    const { items, planOne } = await setUp();
    const sessionId = await planOne();
    const better = await writePlan({ content: { minutes: 45 }, itemId: items.first });

    const before = await readPlan(sessionId);

    expect(before.content?.minutes).toBe(50);

    expect(before.newer).toStrictEqual({ corrects: [], planId: better });
    // Better isn't wrong: nobody is interrupted for it.
    await expect(getPlanNews({ today: MONDAY })).resolves.toStrictEqual([]);

    await changeSchool(answerNewerPlan, { planId: better, revision: 0, sessionId, take: true });

    const after = await readPlan(sessionId);

    expect(after.content?.minutes).toBe(45);
    expect(after.newer).toBeNull();

    await changeSchool(undoPlanChange, { revision: 1, sessionId });

    await expect(readPlan(sessionId)).resolves.toMatchObject({ content: { minutes: 50 } });
  });

  it("tells whoever has a plan with a mistake, once, and puts it right in their own words too", async () => {
    const { items, planOne } = await setUp();
    const sessionId = await planOne();
    await changeWords(sessionId, { goal: "Our own goal", revision: 0 });

    const swap = { from: "Fold the strip.", to: "Fold the strip in half." };
    const corrected = await correctPlan({ planId: items.planId, swap });

    await expect(getPlanNews({ today: MONDAY })).resolves.toMatchObject([
      { id: sessionId, kind: "corrected", title: "Item 1" },
    ]);

    const { newer } = await readPlan(sessionId);

    expect(newer).toStrictEqual({ corrects: [swap], planId: corrected?.planId });

    await changeSchool(answerNewerPlan, {
      planId: corrected?.planId ?? "",
      revision: 1,
      sessionId,
      take: true,
    });

    const { content } = await readPlan(sessionId);

    expect(content?.plan.goal).toBe("Our own goal");
    expect(content?.plan.activity.steps[0]).toBe("Fold the strip in half.");
    await expect(getPlanNews({ today: MONDAY })).resolves.toStrictEqual([]);
  });

  it("says when what was planned got written, and never shows one its readers stopped", async () => {
    const { items, plan } = await setUp();
    const saved = await plan(WEDNESDAY, items.second, null);
    await writePlan({ itemId: items.second, status: "stopped" });

    await expect(getPlanNews({ today: MONDAY })).resolves.toStrictEqual([]);

    await writePlan({ itemId: items.second });
    const [news] = await getPlanNews({ today: MONDAY });

    expect(news).toMatchObject({ kind: "written", title: "Item 2" });

    const sessionId = saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "";

    await expect(readPlan(sessionId)).resolves.toMatchObject({ content: { minutes: 50 } });
  });

  it("owes the writing of what nobody wrote, and stops owing it when it's taken off", async () => {
    const { items, plan, school } = await setUp();
    const saved = await plan(WEDNESDAY, items.second, null);

    const owed = () =>
      school.within((db) => db.schoolDue.findMany({ where: { kind: "writeItem" } }));

    await expect(owed()).resolves.toMatchObject([{ rowId: items.second }]);

    await changeSchool(removePlan, {
      sessionId: saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "",
    });

    await expect(owed()).resolves.toStrictEqual([]);
  });

  it("moves a plan, trades places with the one that's there, and never lands on a day without class", async () => {
    const { items, plan, planOne } = await setUp();
    const sessionId = await planOne(WEDNESDAY);
    await plan(FRIDAY, items.second, null);

    await changeSchool(movePlan, { sessionId, to: { day: FRIDAY, slot: 1 } });
    const { classes } = await readWeek(THIS_WEEK);

    expect(classes.map(({ time, title }) => [time.day, title])).toStrictEqual([
      [MONDAY, "Item 3"],
      [WEDNESDAY, "Item 2"],
      [FRIDAY, "Item 1"],
    ]);

    await expect(
      changeSchool(movePlan, { sessionId, to: { day: "2026-09-19", slot: 1 } }),
    ).resolves.toMatchObject({ reason: "notThere" });

    await expect(
      changeSchool(movePlan, { sessionId, to: { day: LAST_WEDNESDAY, slot: 1 } }),
    ).resolves.toMatchObject({ reason: "notThere" });
  });

  it("puts a plan back with what its teacher changed", async () => {
    const { plan, planOne } = await setUp();
    const sessionId = await planOne();
    await changeWords(sessionId, { goal: "Our own goal", revision: 0 });
    await changeSchool(removePlan, { sessionId });

    await expect(getPlan({ sessionId })).resolves.toStrictEqual({ status: "notFound" });

    await plan(WEDNESDAY);

    const { content } = await readPlan(sessionId);

    expect(content?.plan.goal).toBe("Our own goal");
  });

  it("becomes the class diary once it's taught, and then never changes", async () => {
    const { classSubjectId, planOne } = await setUp();
    const sessionId = await planOne(MONDAY);
    vi.setSystemTime(new Date("2026-09-14T20:00:00Z"));
    const went = { classSubjectId, day: MONDAY, note: "", slot: 1, state: "taught" as const };

    // More of it is left, so it comes again.
    await changeSchool(sayHowItWent, { ...went, isFinished: false });

    await expect(readWeek(THIS_WEEK)).resolves.toMatchObject({ progress: [{ of: 3, taught: 0 }] });

    await changeSchool(sayHowItWent, went);

    await expect(readWeek(THIS_WEEK)).resolves.toMatchObject({ progress: [{ of: 3, taught: 1 }] });

    await expect(changeWords(sessionId, { goal: "Too late", revision: 0 })).resolves.toMatchObject({
      reason: "taught",
    });
  });

  it("is read before class only where the school asked for it, and says when it changed after", async () => {
    const { classSubjectId, planOne, school, signInTeacher } = await setUp();
    const sessionId = await planOne();
    const send = () => changeSchool(sendPlans, { classSubjectId, sessionIds: [sessionId] });

    await expect(send()).resolves.toMatchObject({ reason: "notThere" });

    await school.within((db) =>
      db.school.update({
        data: { settings: { readsPlans: true } },
        where: { id: school.schoolId },
      }),
    );

    await send();

    // A teacher doesn't say their own plan looks good.
    await expect(
      changeSchool(answerPlan, { sessionId, state: "approved", words: "" }),
    ).resolves.toMatchObject({ status: "refused" });

    await school.signIn();
    await changeSchool(answerPlan, { sessionId, state: "approved", words: "Lovely start." });

    await signInTeacher();

    await expect(readPlan(sessionId)).resolves.toMatchObject({
      seen: {
        review: { changedSince: false, state: "approved", words: [{ text: "Lovely start." }] },
      },
    });

    await changeWords(sessionId, { goal: "Changed since", revision: 0 });

    await expect(readPlan(sessionId)).resolves.toMatchObject({
      seen: { review: { changedSince: true } },
    });
  });
});
