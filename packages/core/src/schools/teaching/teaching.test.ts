import { randomUUID } from "node:crypto";
import { eq, foundRow, tables } from "@zoonk/db";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MONDAY, setEarlyMonday } from "../_test-utils/early-monday";
import { HOURS, WEDNESDAY, classAt, makeMathTeacher } from "../_test-utils/math-teacher";
import { makeOneSchool } from "../_test-utils/one-school";
import { setSettings } from "../_test-utils/set-settings";
import { ready } from "../_test-utils/test-school";
import { writeItems, writePlan } from "../_test-utils/written-item";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { setClassHours } from "../classes/set-class-hours";
import { listToday } from "../day/list-today";
import { sayHowItWent } from "../day/say-how-it-went";
import { getLibraryPage } from "../library/get-library";
import { nameItems } from "../library/name-items";
import { correctPlan } from "../library/store-unit";
import { answerNewerPlan, changeClassPlan, undoPlanChange } from "./change-plan";
import { getPlan } from "./get-plan";
import { getPlanList, listComingLessons } from "./get-plan-list";
import { getWeek } from "./get-week";
import { getNextClass } from "./next-class";
import { planOwnVersion } from "./own-versions";
import { getPlanForSkill } from "./plan-for-skill";
import { getClassToPlan, planItem } from "./plan-item";
import { getPlanNews } from "./plan-news";
import { answerPlan, sendPlans } from "./review-plans";
import { movePlan, removePlan } from "./save-plan";

const FRIDAY = "2026-09-18";
const LAST_WEDNESDAY = "2026-09-09";
const THANKSGIVING = "2026-11-26";
const THANKSGIVING_WEEK = { day: THANKSGIVING, firstWeekday: 1 };

async function readPlan(sessionId: string) {
  const answer = await getPlan({ sessionId });

  if (answer.status !== "ready") {
    throw new Error(`Expected a plan, got ${answer.status}`);
  }

  return answer.data;
}

/** What her phone says of today's class, and of when that subject meets next. */
async function readTopics() {
  const { classes, meetings } = await ready(askSchool(listToday, { bringsTopics: true }));
  return [meetings[0]?.topic, classes[0]?.subjects[0]?.topic];
}

const THIS_WEEK = { day: null, firstWeekday: 1 };

async function readWeek(week: Parameters<typeof getWeek>[0]) {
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

  return changeSchool(changeClassPlan, {
    content: { hasCheck, hasWorksheet, minutes, plan: { ...plan, goal } },
    revision,
    said: "Make it harder",
    sessionId,
  });
}

/** Another school where the same teacher has a class that follows the same items, beside a colleague. */
async function makeOtherSchool({ curriculum, email }: { curriculum: string; email: string }) {
  const place = { inClass: "7B", subject: "math" } as const;

  const school = await makeOneSchool({
    classes: [{ grade: "6", name: "7B", students: [["Ivy", "Sato"]], subjects: ["math"] }],
    name: "Harbor School",
    staff: [{ email, name: ["Grace", "Lin"], place, role: "teacher" }],
    timeZone: "America/New_York",
  });

  const classSubjectId = school.subjectId("7B", "math");

  await school.within((db) =>
    db
      .update(tables.classSubjects)
      .set({
        grades: [{ curriculum, grade: "6" }],
        meets: [{ day: 3, ends: "10:20", starts: "09:30" }],
      })
      .where(eq(tables.classSubjects.id, classSubjectId))
      .returning()
      .then(foundRow),
  );

  return { classSubjectId, school };
}

describe("a teacher's plans", () => {
  beforeEach(() => setEarlyMonday());

  afterEach(() => vi.useRealTimers());

  it("keep their order when only the first one has to move", async () => {
    const { classSubjectId, items, plan, planOne, school, signInTeacher } = await makeMathTeacher();
    await planOne(MONDAY);
    await ready(plan(WEDNESDAY, items.second, null));
    await school.signInAgain();

    // Mondays are gone, and what was on one takes Wednesday from what comes after it.
    await ready(
      changeSchool(setClassHours, {
        classId: school.classId("6A"),
        hours: [{ classSubjectId, meets: [classAt(3), classAt(5)], was: HOURS }],
      }),
    );

    await signInTeacher();
    const { classes } = await readWeek({ day: MONDAY, firstWeekday: 1 });

    expect(
      classes
        .filter(({ planned }) => planned !== null)
        .map(({ itemIds, time }) => [time.day, ...itemIds].join(" ")),
    ).toStrictEqual([`${WEDNESDAY} ${items.first}`, `${FRIDAY} ${items.second}`]);
  });

  it("go with the class to its new hours, in their order, and leave what was taught where it was", async () => {
    const { classSubjectId, items, plan, planOne, school, signInTeacher, teach } =
      await makeMathTeacher();

    await planOne(MONDAY);

    await ready(teach(MONDAY));

    await ready(plan(WEDNESDAY, items.second, null));
    await ready(plan(FRIDAY, items.third, null));
    await school.signInAgain();

    // Mondays are gone, and Wednesdays and Fridays became Tuesdays and Thursdays.
    await ready(
      changeSchool(setClassHours, {
        classId: school.classId("6A"),
        hours: [{ classSubjectId, meets: [classAt(2), classAt(4)], was: HOURS }],
      }),
    );

    await signInTeacher();
    const { classes } = await readWeek({ day: MONDAY, firstWeekday: 1 });
    const { classes: next } = await readWeek({ day: "2026-09-22", firstWeekday: 1 });

    const show = (week: typeof classes) =>
      week
        .filter(({ planned }) => planned !== null)
        .map(({ itemIds, time }) => [time.day, ...itemIds].join(" "))
        .toSorted((a, b) => a.localeCompare(b));

    expect([...show(classes), ...show(next)]).toStrictEqual([
      `${MONDAY} ${items.first}`,
      `2026-09-17 ${items.second}`,
      `2026-09-22 ${items.third}`,
    ]);
  });

  it("puts Wednesday 9:30 in New York before 9 in Chicago on Tuesday off", async () => {
    const { items, signInTeacher, teacher } = await makeMathTeacher();
    await makeOtherSchool({ curriculum: items.curriculum, email: teacher.email });
    await signInTeacher();
    vi.setSystemTime(new Date("2026-09-15T12:00:00Z"));

    const coming = await listComingLessons();

    expect(coming.map(({ className }) => className)).toStrictEqual(["7B", "6A"]);
  });

  it("tells her phone what each class is on next, planned or not", async () => {
    const { classSubjectId, items, planOne } = await makeMathTeacher();
    const [{ title } = { title: "" }] = await nameItems([items.first]);

    const topic = { classSubjectId, isWritten: true, picture: null, title };

    await expect(readTopics()).resolves.toStrictEqual([
      { ...topic, planId: null },
      { ...topic, planId: null },
    ]);

    const planId = await planOne(MONDAY);

    // The day's own plan says it already.
    await expect(readTopics()).resolves.toStrictEqual([null, { ...topic, planId }]);
  });

  it("offers her own version of a class wherever she plans it next, and to nobody else", async () => {
    const { classSubjectId, items, planOne, school, signInTeacher, teacher } =
      await makeMathTeacher();

    const { curriculum, first: itemId } = items;
    const other = await makeOtherSchool({ curriculum, email: teacher.email });
    const at = { classSubjectId: other.classSubjectId, gradeKey: null, itemId };

    await signInTeacher();
    const classId = school.classId("6A");
    const coming = await listComingLessons({ classId });

    expect(new Set(coming.map((lesson) => lesson.classId))).toStrictEqual(new Set([classId]));

    const versionId = await planOne();
    await changeWords(versionId, { goal: "Fold it in three", revision: 0 });

    // Her plan for one class says which other class of hers could have it, at any school.
    await expect(
      getNextClass({ classSubjectId, itemId, schoolId: school.schoolId, sessionId: versionId }),
    ).resolves.toMatchObject({ className: "7B", classSubjectId: other.classSubjectId, versionId });

    // Planned as everybody has it, it says there's one of her own.
    const planned = await planItem({ ...at, day: WEDNESDAY, slot: 1 });
    const plannedId = planned.status === "ready" ? planned.data.sessionId : "";

    await expect(readPlan(plannedId)).resolves.toMatchObject({
      own: { className: "6A", versionId },
      seen: { day: WEDNESDAY },
    });

    const place = { itemId, revision: 0, sessionId: plannedId, versionId };
    await ready(changeWords(plannedId, { goal: "Keep these words", revision: 0 }));

    await expect(planOwnVersion(place)).resolves.toMatchObject({ reason: "changedElsewhere" });

    await expect(readPlan(plannedId)).resolves.toMatchObject({
      content: { plan: { goal: "Keep these words" } },
    });

    const { revision } = await ready(
      changeSchool(undoPlanChange, { revision: 1, sessionId: plannedId }),
    );

    await ready(planOwnVersion({ ...place, revision }));

    await expect(readPlan(plannedId)).resolves.toMatchObject({
      content: { plan: { goal: "Fold it in three" } },
      own: null,
      seen: { said: null, undoes: true },
    });

    // The other school's principal plans for that class too, and finds nothing of the first school.
    await other.school.signIn();

    await expect(readPlan(plannedId)).resolves.toMatchObject({ own: null });
    await expect(planOwnVersion(place)).resolves.toStrictEqual({ status: "notFound" });

    // Nor does the first school's own.
    await school.signIn();

    await expect(planOwnVersion(place)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("suggests the week in the curriculum's order, around what's planned and what was missed", async () => {
    const { classSubjectId, items, plan } = await makeMathTeacher();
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

  it("finds where a class would learn one skill, and says when it already did", async () => {
    const { classSubjectId, items, planOne } = await makeMathTeacher();
    const skillId = randomUUID();

    await changeSharedLibrary((db) =>
      db
        .insert(tables.curriculumItemSkills)
        .values({ itemId: items.first, linkedBy: "test", share: 1, skillId })
        .returning()
        .then(foundRow),
    );

    const find = (id: string) => getPlanForSkill({ classSubjectId, skillId: id });
    const place = { gradeKey: null, isWritten: true, itemId: items.first, title: "Item 1" };

    await expect(find(skillId)).resolves.toStrictEqual({ ...place, wasTaught: false });
    await expect(find(randomUUID())).resolves.toBeNull();

    await planOne("2026-09-14");

    await changeSchool(sayHowItWent, {
      classSubjectId,
      day: "2026-09-14",
      isFinished: true,
      note: "",
      slot: 1,
      state: "taught",
    });

    await expect(find(skillId)).resolves.toStrictEqual({ ...place, wasTaught: true });
  });

  it("plans the year's first classes in the holidays before it", async () => {
    vi.setSystemTime(new Date("2026-06-20T15:00:00Z"));
    const { items, planOne, school } = await makeMathTeacher();

    await expect(getPlanList({ classId: school.classId("6A") })).resolves.toMatchObject({
      data: { suggested: [{ item: { id: items.first }, time: { day: "2026-08-24" } }, {}, {}] },
    });

    const sessionId = await planOne("2026-08-24");

    // Where it can be moved to are its first days too.
    await expect(getPlan({ sessionId })).resolves.toMatchObject({
      data: {
        seen: {
          class: {
            times: expect.arrayContaining([expect.objectContaining({ day: "2026-08-26" })]),
          },
        },
      },
    });
  });

  it("shows what comes next with no day while nobody said when the class meets, and nothing once its year is over", async () => {
    const { classSubjectId, items, school } = await makeMathTeacher();
    const readList = () => getPlanList({ classId: school.classId("6A") });

    await school.within((db) =>
      db
        .update(tables.classSubjects)
        .set({ meets: [] })
        .where(eq(tables.classSubjects.id, classSubjectId))
        .returning()
        .then(foundRow),
    );

    await expect(readList()).resolves.toMatchObject({
      data: { free: [], suggested: [{ item: { id: items.first }, time: null }, {}, {}] },
    });

    vi.setSystemTime(new Date("2027-08-01T15:00:00Z"));

    await expect(readList()).resolves.toMatchObject({ data: { suggested: [], uncharted: [] } });
  });

  it("opens a topic for the class a principal came from, whom they don't teach", async () => {
    const { classSubjectId, items, school } = await makeMathTeacher();
    await school.signIn();
    const page = { itemId: items.first, schoolId: school.schoolId };

    await expect(getLibraryPage({ ...page, classSubjectId })).resolves.toMatchObject({
      data: { track: { className: "6A" } },
    });

    await expect(getLibraryPage(page)).resolves.toMatchObject({ data: { track: null } });
  });

  it("suggests nothing on a holiday, and takes no plan there", async () => {
    const { classSubjectId, plan, school } = await makeMathTeacher();

    await school.within((db) =>
      db
        .update(tables.classSubjects)
        .set({ meets: [classAt(3), classAt(4)] })
        .where(eq(tables.classSubjects.id, classSubjectId))
        .returning()
        .then(foundRow),
    );

    const week = await readWeek(THANKSGIVING_WEEK);

    expect(week.classes.map(({ time }) => time.day)).toStrictEqual(["2026-11-25"]);
    await expect(plan(THANKSGIVING)).resolves.toMatchObject({ reason: "notThere" });
    await expect(plan(MONDAY)).resolves.toMatchObject({ reason: "notThere" });
  });

  it("opens the week of the next class once this one's are over, and still shows what was taught in it", async () => {
    const { classSubjectId, items, school } = await makeMathTeacher();

    // Written down on a Tuesday, when this class never meets.
    await school.within((db) =>
      db
        .insert(tables.classSessions)
        .values({
          classSubjectId,
          day: new Date("2026-09-15"),
          state: "taught",
          taughtItemIds: [items.first],
        })
        .returning()
        .then(foundRow),
    );

    vi.setSystemTime(new Date("2026-09-19T15:00:00Z"));

    await expect(readWeek(THIS_WEEK)).resolves.toMatchObject({ from: "2026-09-21" });

    const { classes } = await readWeek({ day: MONDAY, firstWeekday: 1 });
    const taught = classes.filter(({ planned }) => planned);

    expect(taught).toMatchObject([{ time: { day: "2026-09-15" }, title: "Item 1" }]);
  });

  it("never puts a plan over another, and planning the same twice is once", async () => {
    const { items, plan } = await makeMathTeacher();
    const first = await plan(WEDNESDAY);

    await expect(plan(WEDNESDAY, items.second, null)).resolves.toMatchObject({ reason: "taken" });
    await expect(plan(WEDNESDAY)).resolves.toStrictEqual(first);
  });

  it("refuses a plan that isn't about what's being planned", async () => {
    const { items, plan } = await makeMathTeacher();
    const other = await writeItems();

    await expect(plan(WEDNESDAY, items.second)).resolves.toMatchObject({ reason: "notThere" });

    await expect(plan(WEDNESDAY, randomUUID(), null)).resolves.toMatchObject({
      reason: "notThere",
    });

    await expect(plan(WEDNESDAY, items.first, other.planId)).resolves.toMatchObject({
      reason: "notThere",
    });
  });

  it("refuses a promised time another plan took and skips elapsed classes for automatic placement", async () => {
    const { classSubjectId, items, planOne } = await makeMathTeacher();
    vi.setSystemTime(new Date("2026-09-14T20:00:00Z"));
    await planOne(WEDNESDAY);
    const wanted = { classSubjectId, gradeKey: null, itemId: items.second };

    await expect(planItem({ ...wanted, day: WEDNESDAY, slot: 1 })).resolves.toMatchObject({
      reason: "taken",
    });

    const { sessionId } = await ready(planItem(wanted));

    await expect(readPlan(sessionId)).resolves.toMatchObject({ seen: { day: FRIDAY } });
  });

  it("puts a topic on the next empty time, with the newest version, and once when it's pressed twice", async () => {
    const { classSubjectId, items, planOne } = await makeMathTeacher();
    await planOne(MONDAY);

    const use = (itemId: string) => planItem({ classSubjectId, gradeKey: null, itemId });
    const [first, again] = [await use(items.second), await use(items.second)];

    expect(first).toStrictEqual(again);

    const sessionId = first.status === "ready" ? first.data.sessionId : "";

    // Nobody wrote it yet, and Monday already has another plan.
    await expect(readPlan(sessionId)).resolves.toMatchObject({
      seen: { day: WEDNESDAY, planId: null },
      wait: { kind: "writing" },
    });
  });

  it("goes back to an earlier grade's topic of its subject, and never to another subject's", async () => {
    const { classSubjectId, items, school } = await makeMathTeacher();
    const itemId = items.second;

    const moveTo = (subject: string) =>
      changeSharedLibrary((db) =>
        db
          .update(tables.curriculumItems)
          .set({ gradeKeys: ["4"], subjectKeys: [subject] })
          .where(eq(tables.curriculumItems.id, itemId))
          .returning()
          .then(foundRow),
      );

    const use = () => planItem({ classSubjectId, gradeKey: null, itemId });
    await moveTo("history");

    await expect(use()).resolves.toMatchObject({ reason: "notThere" });

    await moveTo("math");

    await expect(getLibraryPage({ itemId, schoolId: school.schoolId })).resolves.toMatchObject({
      data: { track: { classSubjectId } },
    });

    await expect(use()).resolves.toMatchObject({ status: "ready" });
  });

  it("counts who a plan is given to: the class, or one grade of it", async () => {
    const { classSubjectId, items, school } = await makeMathTeacher();

    await school.within(async (db) => {
      const id = school.classId("6A");

      await db
        .update(tables.schoolClasses)
        .set({ gradeKeys: ["5", "6"] })
        .where(eq(tables.schoolClasses.id, id));

      await db
        .update(tables.enrollments)
        .set({ gradeKey: "5" })
        .where(eq(tables.enrollments.classId, id));
    });

    const topic = { classSubjectId, itemId: items.first, schoolId: school.schoolId };

    await expect(getLibraryPage({ ...topic, gradeKey: "6" })).resolves.toMatchObject({
      data: { track: { classSubjectId, gradeKey: "6" } },
    });

    await expect(getLibraryPage({ ...topic, gradeKey: "7" })).resolves.toMatchObject({
      status: "notFound",
    });

    const countFor = async (gradeKey: string | null) => {
      const asked = await getClassToPlan({ classSubjectId, gradeKey, itemId: items.first });
      return asked.status === "ready" ? asked.data.class.students : asked.status;
    };

    await expect(countFor(null)).resolves.toBe(1);
    await expect(countFor("5")).resolves.toBe(1);
    await expect(countFor("6")).resolves.toBe(0);
  });

  it("changes the school's own copy and never the one everybody has", async () => {
    const { items, planOne } = await makeMathTeacher();
    const sessionId = await planOne();

    await changeWords(sessionId, { goal: "Our own goal", revision: 0 });

    const { changes, content, seen } = await readPlan(sessionId);

    expect(content?.plan.goal).toBe("Our own goal");
    expect(changes?.steps).toStrictEqual([null, null, null, null]);
    expect(seen).toMatchObject({ said: "Make it harder", undoes: true });

    const elsewhere = await makeMathTeacher();
    const { signInTeacher } = elsewhere;
    await signInTeacher();

    expect(items.planId).not.toBe(elsewhere.items.planId);
  });

  it("asks when two tabs change one plan, and undo goes back", async () => {
    const { planOne } = await makeMathTeacher();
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
    const { items, planOne } = await makeMathTeacher();
    const sessionId = await planOne();
    const better = await writePlan({ content: { minutes: 45 }, itemId: items.first });

    const before = await readPlan(sessionId);

    expect(before.content?.minutes).toBe(50);

    expect(before.newer).toStrictEqual({ corrects: [], planId: better });
    // Better isn't wrong: nobody is interrupted for it.
    await expect(getPlanNews()).resolves.toStrictEqual([]);

    await changeSchool(answerNewerPlan, { planId: better, revision: 0, sessionId, take: true });

    const after = await readPlan(sessionId);

    expect(after.content?.minutes).toBe(45);
    expect(after.newer).toBeNull();

    await changeSchool(undoPlanChange, { revision: 1, sessionId });

    await expect(readPlan(sessionId)).resolves.toMatchObject({ content: { minutes: 50 } });
  });

  it("tells whoever has a plan with a mistake, once, and puts it right in their own words too", async () => {
    const { items, planOne } = await makeMathTeacher();
    const sessionId = await planOne();
    await changeWords(sessionId, { goal: "Our own goal", revision: 0 });

    const swap = { from: "Fold the strip.", to: "Fold the strip in half." };

    const corrected = await changeSharedLibrary((db) =>
      correctPlan({ db, planId: items.planId, swap }),
    );

    await expect(getPlanNews()).resolves.toMatchObject([
      { id: sessionId, kind: "corrected", title: "Item 1" },
    ]);

    const { newer } = await readPlan(sessionId);

    expect(newer).toStrictEqual({ corrects: [swap], planId: corrected });

    await changeSchool(answerNewerPlan, {
      planId: corrected ?? "",
      revision: 1,
      sessionId,
      take: true,
    });

    const { content } = await readPlan(sessionId);

    expect(content?.plan.goal).toBe("Our own goal");
    expect(content?.plan.activity.steps[0]).toBe("Fold the strip in half.");
    await expect(getPlanNews()).resolves.toStrictEqual([]);
  });

  it("says when what was planned got written, and never shows one its readers stopped", async () => {
    const { items, plan } = await makeMathTeacher();
    const saved = await plan(WEDNESDAY, items.second, null);
    await writePlan({ itemId: items.second, status: "stopped" });

    await expect(getPlanNews()).resolves.toStrictEqual([]);

    await writePlan({ itemId: items.second });
    const [news] = await getPlanNews();

    expect(news).toMatchObject({ kind: "written", title: "Item 2" });

    const sessionId = saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "";

    await expect(readPlan(sessionId)).resolves.toMatchObject({ content: { minutes: 50 } });
  });

  it("owes the writing of what nobody wrote, and stops owing it when it's taken off", async () => {
    const { items, plan, school } = await makeMathTeacher();
    const saved = await plan(WEDNESDAY, items.second, null);

    const owed = () =>
      school.within((db) => db.query.schoolDues.findMany({ where: { kind: "writeItem" } }));

    await expect(owed()).resolves.toMatchObject([{ rowId: items.second }]);

    await changeSchool(removePlan, {
      itemId: items.second,
      sessionId: saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "",
    });

    await expect(owed()).resolves.toStrictEqual([]);
  });

  it("moves a plan, trades places with the one that's there, and never lands on a day without class", async () => {
    const { items, plan, planOne } = await makeMathTeacher();
    const sessionId = await planOne(WEDNESDAY);
    await plan(FRIDAY, items.second, null);

    await changeSchool(movePlan, { itemId: items.first, sessionId, to: { day: FRIDAY, slot: 1 } });
    const { classes } = await readWeek(THIS_WEEK);

    expect(classes.map(({ time, title }) => [time.day, title])).toStrictEqual([
      [MONDAY, "Item 3"],
      [WEDNESDAY, "Item 2"],
      [FRIDAY, "Item 1"],
    ]);

    await expect(
      changeSchool(movePlan, {
        itemId: items.first,
        sessionId,
        to: { day: "2026-09-19", slot: 1 },
      }),
    ).resolves.toMatchObject({ reason: "notThere" });

    await expect(
      changeSchool(movePlan, {
        itemId: items.first,
        sessionId,
        to: { day: LAST_WEDNESDAY, slot: 1 },
      }),
    ).resolves.toMatchObject({ reason: "notThere" });
  });

  it("still opens a class whose requirement the curriculum doesn't ask anymore, and plans it no more", async () => {
    const { items, plan, planOne } = await makeMathTeacher();
    const sessionId = await planOne();

    await changeSharedLibrary((db) =>
      db
        .update(tables.curriculumItems)
        .set({ isTeachable: false })
        .where(eq(tables.curriculumItems.id, items.first))
        .returning()
        .then(foundRow),
    );

    await expect(readPlan(sessionId)).resolves.toMatchObject({
      item: { id: items.first, isOffered: false },
      shared: { id: items.planId },
    });

    await expect(plan(FRIDAY)).resolves.toMatchObject({ reason: "notThere" });
  });

  it("refuses a change asked about a plan another has replaced since", async () => {
    const { items, plan, planOne } = await makeMathTeacher();
    const sessionId = await planOne();
    const { itemId, revision } = { itemId: items.first, revision: 0 };
    await changeSchool(removePlan, { itemId, sessionId });
    await plan(WEDNESDAY, items.third, null);

    await writePlan({ itemId: items.third });

    await expect(changeWords(sessionId, { goal: "Theirs", revision })).resolves.toMatchObject({
      reason: "changedElsewhere",
    });

    // Neither does a late press on the old page take the new one away, or move it.
    await expect(changeSchool(removePlan, { itemId, sessionId })).resolves.toMatchObject({
      reason: "changedElsewhere",
    });

    await expect(readPlan(sessionId)).resolves.toMatchObject({
      item: { id: items.third },
      seen: { own: null },
    });
  });

  it("keeps what was taught when its plan was written after the class was planned", async () => {
    const { classSubjectId, items, plan } = await makeMathTeacher();
    const saved = await plan(MONDAY, items.third, null);
    const sessionId = saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "";
    const planId = await writePlan({ itemId: items.third });
    const { content } = await readPlan(sessionId);
    const goal = content?.plan.goal ?? "";

    vi.setSystemTime(new Date("2026-09-14T20:00:00Z"));

    await changeSchool(sayHowItWent, {
      classSubjectId,
      day: MONDAY,
      note: "",
      slot: 1,
      state: "taught",
    });

    await changeSharedLibrary((db) =>
      correctPlan({ db, planId, swap: { from: goal, to: "Another goal" } }),
    );

    // It stays as it was, and says what was wrong.
    await expect(readPlan(sessionId)).resolves.toMatchObject({
      content: { plan: { goal } },
      newer: { corrects: [{ from: goal, to: "Another goal" }] },
    });
  });

  it("puts right every mistake found since the teacher's version, in order", async () => {
    const { items, planOne } = await makeMathTeacher();
    const sessionId = await planOne();
    await changeWords(sessionId, { goal: "Our own goal", revision: 0 });
    const { content } = await readPlan(sessionId);
    const [title, minutes] = [content?.plan.title ?? "", content?.plan.activity.title ?? ""];

    for (const swap of [
      { from: title, to: "First fix" },
      { from: minutes, to: "Second fix" },
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- Each is a version of the one before.
      await changeSharedLibrary((db) => correctPlan({ db, planId: items.planId, swap }));
    }

    const { newer, seen } = await readPlan(sessionId);

    expect(newer?.corrects.map(({ to }) => to)).toStrictEqual(["First fix", "Second fix"]);

    await changeSchool(answerNewerPlan, {
      planId: newer?.planId ?? "",
      revision: seen.revision,
      sessionId,
      take: true,
    });

    await expect(readPlan(sessionId)).resolves.toMatchObject({
      content: {
        plan: { activity: { title: "Second fix" }, goal: "Our own goal", title: "First fix" },
      },
      newer: null,
    });
  });

  it("puts a plan back with what its teacher changed", async () => {
    const { items, plan, planOne } = await makeMathTeacher();
    const sessionId = await planOne();
    await changeWords(sessionId, { goal: "Our own goal", revision: 0 });
    await changeSchool(removePlan, { itemId: items.first, sessionId });

    await expect(getPlan({ sessionId })).resolves.toStrictEqual({ status: "notFound" });

    await plan(WEDNESDAY);

    const { content } = await readPlan(sessionId);

    expect(content?.plan.goal).toBe("Our own goal");
  });

  it("becomes the class diary once it's taught, and then never changes", async () => {
    const { classSubjectId, planOne } = await makeMathTeacher();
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

  it("asks for another reading when what's planned isn't what was read", async () => {
    const { classSubjectId, items, plan, school, signInTeacher } = await makeMathTeacher();

    await setSettings(school.schoolId, { readsPlans: true });

    const saved = await plan(WEDNESDAY, items.second, null);
    const sessionId = saved.status === "ready" ? (saved.data.sessionIds[0] ?? "") : "";
    const read = { planId: null, revision: 0 };
    await changeSchool(sendPlans, { classSubjectId, sessionIds: [sessionId] });

    await school.signIn();

    await expect(
      changeSchool(answerPlan, {
        read: { planId: items.planId, revision: 0 },
        sessionId,
        state: "approved",
        words: "",
      }),
    ).resolves.toMatchObject({ reason: "changedElsewhere" });

    await changeSchool(answerPlan, { read, sessionId, state: "approved", words: "" });

    // Another item, just as unwritten, takes its time: nobody read that one.
    await signInTeacher();
    await changeSchool(removePlan, { itemId: items.second, sessionId });
    await plan(WEDNESDAY, items.third, null);

    await expect(readPlan(sessionId)).resolves.toMatchObject({ seen: { review: null } });
  });

  it("is read before class only where the school asked for it, and says when it changed after", async () => {
    const { classSubjectId, items, planOne, school, signInTeacher } = await makeMathTeacher();
    const sessionId = await planOne();
    const read = { planId: items.planId, revision: 0 };
    const send = () => changeSchool(sendPlans, { classSubjectId, sessionIds: [sessionId] });

    await expect(send()).resolves.toMatchObject({ reason: "notThere" });

    await setSettings(school.schoolId, { readsPlans: true });

    await send();

    // A teacher doesn't say their own plan looks good.
    await expect(
      changeSchool(answerPlan, { read, sessionId, state: "approved", words: "" }),
    ).resolves.toMatchObject({ status: "refused" });

    await school.signIn();
    await changeSchool(answerPlan, { read, sessionId, state: "approved", words: "Lovely start." });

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
