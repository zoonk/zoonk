import { randomUUID } from "node:crypto";
import { type Item, eq, foundRow, inArray, db as library, tables } from "@zoonk/db";
import { lessonSkillFixture } from "@zoonk/testing/fixtures/library-lessons";
import { playableLessonFixture } from "@zoonk/testing/fixtures/playable-lessons";
import {
  itemFixture,
  skillFixture,
  skillPrerequisiteFixture,
} from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { forbidAi } from "@zoonk/testing/forbid-ai";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { addAnswers } from "../_test-utils/add-answers";
import { followCurriculum } from "../_test-utils/followed-items";
import { toMathTeacher } from "../_test-utils/math-teacher";
import { makeOneSchool } from "../_test-utils/one-school";
import { signInToSchool } from "../_test-utils/sign-in";
import { loadTestCurriculum } from "../_test-utils/test-curriculum";
import { ready } from "../_test-utils/test-school";
import { writeItems } from "../_test-utils/written-item";
import { askSchool, changeSchool } from "../access/run-school-capability";
import { changeSharedLibrary } from "../access/shared-library";
import { listGradeItems } from "../library/shared-items";
import { takeBackWork } from "../work/give-work";
import { seeClassWork } from "../work/see-class-work";
import { askForMissing, askForStops } from "./ask-for-missing";
import { getPathsToGive } from "./get-paths-to-give";
import { addToPath, givePaths } from "./give-paths";
import { type PathsToGive, type StopToGive } from "./path-contract";
import { readPathPlace } from "./path-shape";
import { seeClassPaths } from "./see-class-paths";
import { seeStudentSkill } from "./see-student-skill";
import { seeStudentWork } from "./see-student-work";
import { toStopToGive } from "./stop-to-give";

const AVA = ["Ava", "Moss"] as const;
const BEN = ["Ben", "Ito"] as const;
const CLEO = ["Cleo", "Diaz"] as const;

const daysAgo = (days: number) => new Date(Date.now() - days * MS_PER_DAY);

const QUESTIONS = 4;

const ask = (skillId: string) =>
  Promise.all(
    Array.from({ length: QUESTIONS }, () => itemFixture({ skillId, stage: "youngTeens" })),
  );

/** What the library has: a skill built on another, questions on both, and a lesson that asks one of the goal's. */
async function writeSkills() {
  const [before, goal, bare] = await Promise.all([skillFixture(), skillFixture(), skillFixture()]);
  await skillPrerequisiteFixture({ prerequisiteId: before.id, skillId: goal.id });

  const [onBefore, onGoal, { lesson, steps }] = await Promise.all([
    ask(before.id),
    ask(goal.id),
    playableLessonFixture({ lesson: { stage: "youngTeens" }, steps: ["explanation", "check"] }),
  ]);

  await lessonSkillFixture({ lessonId: lesson.id, skillId: goal.id });
  const check = steps.find(({ kind }) => kind === "check");

  await library
    .update(tables.steps)
    .set({ itemId: onGoal[0]?.id })
    .where(eq(tables.steps.id, check?.id ?? ""))
    .returning()
    .then(foundRow);

  return { bare, before, goal, lesson, onBefore, onGoal };
}

const idsOf = (items: readonly Item[]) => items.map(({ id }) => id).toSorted();

describe("a learning path", () => {
  let shelf: Awaited<ReturnType<typeof writeSkills>>;
  let items: Awaited<ReturnType<typeof writeItems>>;
  let school: Awaited<ReturnType<typeof makeOneSchool>>;
  let classId: string;
  let classSubjectId: string;

  const askInTopics = (itemIds: readonly string[]) =>
    changeSharedLibrary((db) =>
      db
        .insert(tables.curriculumItemSkills)
        .values(
          itemIds.map((itemId) => ({ itemId, linkedBy: "test", share: 1, skillId: shelf.bare.id })),
        ),
    );

  beforeAll(async () => {
    [shelf, items] = await Promise.all([writeSkills(), writeItems()]);

    // The one skill nobody has a lesson on is an official topic's, so somebody can write it.
    await askInTopics([items.second]);

    // Another school had that topic's written, in the language it teaches in.
    const { lesson } = await playableLessonFixture({
      lesson: { language: "es", stage: "youngTeens" },
    });

    await changeSharedLibrary((db) =>
      db
        .insert(tables.curriculumItemLessons)
        .values({
          checkedAt: new Date(),
          checkedBy: "test",
          itemId: items.second,
          lessonId: lesson.id,
        }),
    );
  });

  beforeEach(async () => {
    forbidAi();
    const teacher = await userFixture({ name: "Grace Lin" });

    school = await makeOneSchool({
      classes: [
        { grade: "6", name: "6A", students: [AVA, BEN, CLEO], subjects: ["math", "science"] },
      ],
      staff: [toMathTeacher(teacher.email)],
    });

    classId = school.classId("6A");
    classSubjectId = await followCurriculum(school, items);

    await signInToSchool(teacher);
  });

  const answer = (
    name: readonly [string, string],
    { answers, days = 3, skillId }: { answers: string; days?: number; skillId: string },
  ) =>
    school.within((db) =>
      addAnswers(db, {
        answers,
        classId,
        classSubjectId,
        enrollmentId: school.enrollmentId(name),
        personId: school.personId(name),
        skillId,
        startsAt: daysAgo(days),
      }),
    );

  const propose = async (asked: { personIds?: string[]; skillId?: string } = {}) => {
    const found = await ready(getPathsToGive({ classId, ...asked }));

    if (!found) {
      throw new Error("Expected paths to give.");
    }

    return found;
  };

  const give = ({ rows }: PathsToGive, key?: string) =>
    changeSchool(
      givePaths,
      {
        classId,
        paths: rows.map((row) => ({
          classSubjectId: row.classSubjectId,
          enrollmentIds: row.students.map(({ enrollmentId }) => enrollmentId),
          goalSkillId: row.goal.id,
          stops: row.stops.map((stop) => toStopToGive(stop)),
        })),
      },
      { key },
    );

  /** In the order they're done: a path's are all given in one moment. */
  const listGiven = async () => {
    const given = await school.within((db) =>
      db.query.assignments.findMany({ where: { classId, path: { isNotNull: true } } }),
    );

    const placeOf = (row: (typeof given)[number]) => readPathPlace(row)?.position ?? 0;
    return given.toSorted((a, b) => placeOf(a) - placeOf(b));
  };

  const askFor = (itemId: string) =>
    askForMissing({
      asks: [
        { age: 11, classSubjectId, gradeKey: "6", itemIds: [itemId], skillIds: [shelf.bare.id] },
      ],
    });

  const seeFirst = async () => {
    const { paths } = await ready(askSchool(seeClassPaths, { classId }));
    return paths[0];
  };

  /** Ends an activity as its student would, whatever they got. */
  const finish = (assignmentId: string, name: readonly [string, string]) =>
    school.within((db) =>
      db
        .insert(tables.works)
        .values({
          assignmentId,
          classId,
          enrollmentId: school.enrollmentId(name),
          finishedAt: new Date(),
          personId: school.personId(name),
          state: "finished",
        }),
    );

  it("puts who would do the same together, and asks nothing the lesson just asked", async () => {
    const { before, goal, lesson, onBefore, onGoal } = shelf;

    for (const name of [AVA, BEN]) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as a class answers.
      await answer(name, { answers: "WWW", skillId: goal.id });
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await answer(name, { answers: "WW", days: 9, skillId: before.id });
    }

    // Two of each is getting there, and nobody who is has one before they're picked.
    await answer(CLEO, { answers: "RWRW", skillId: goal.id });

    const { rows } = await propose();

    expect(rows).toHaveLength(1);

    const [row] = rows;

    expect(row?.students.map(({ name }) => name.short)).toStrictEqual(["Ben", "Ava"]);

    expect(row?.stops).toMatchObject([
      { kind: "practice", skillId: before.id, state: "ready" },
      { kind: "lesson", lessonId: lesson.id, state: "ready" },
      { kind: "practice", skillId: goal.id, state: "ready" },
    ]);

    expect(row?.stops[0]?.itemIds.toSorted()).toStrictEqual(idsOf(onBefore));
    expect(row?.stops[2]?.itemIds.toSorted()).toStrictEqual(idsOf(onGoal.slice(1)));

    const picked = await propose({ personIds: [school.personId(CLEO)] });

    expect(picked.rows[0]?.stops).toMatchObject([{ kind: "practice", skillId: goal.id }]);
  });

  it("gives one path however often and by whomever it's pressed, and none that isn't there", async () => {
    await answer(AVA, { answers: "WWW", skillId: shelf.goal.id });
    await answer(BEN, { answers: "WWW", skillId: shelf.goal.id });
    const proposed = await propose();
    const key = randomUUID();

    const answers = await Promise.all([give(proposed, key), give(proposed, key), give(proposed)]);

    expect(answers.map(({ status }) => status)).toStrictEqual(["ready", "ready", "ready"]);

    const given = await listGiven();

    expect(given).toHaveLength(4);
    expect(new Set(given.map((row) => readPathPlace(row)?.id)).size).toBe(2);
    expect(given.every(({ enrollmentIds }) => enrollmentIds.length === 1)).toBe(true);

    // Whoever has one open isn't somebody to give one to.
    await expect(propose()).resolves.toMatchObject({ rows: [] });

    await expect(ready(give(proposed))).resolves.toMatchObject({
      givenTo: [],
      had: [school.enrollmentId(BEN), school.enrollmentId(AVA)],
    });

    // A subject somebody else teaches isn't this teacher's to give in.
    await expect(
      give({
        ...proposed,
        rows: proposed.rows.map((row) => ({
          ...row,
          classSubjectId: school.subjectId("6A", "science"),
        })),
      }),
    ).resolves.toStrictEqual({ reason: "notThere", status: "refused" });
  });

  it("says how far along it is, and that somebody who did it all still needs a hand", async () => {
    await answer(AVA, { answers: "WWW", skillId: shelf.goal.id });
    await ready(give(await propose()));

    await expect(seeFirst()).resolves.toMatchObject({ done: 0, of: 2, stillNeeds: false });

    const [lesson, practice] = await listGiven();
    await finish(lesson?.id ?? "", AVA);

    await expect(seeFirst()).resolves.toMatchObject({ done: 1, of: 2, stillNeeds: false });

    await finish(practice?.id ?? "", AVA);

    await expect(seeFirst()).resolves.toMatchObject({
      done: 2,
      of: 2,
      personId: school.personId(AVA),
      stillNeeds: true,
    });

    // With that one over, there's another to give.
    await expect(propose()).resolves.toMatchObject({ rows: [{ goal: { id: shelf.goal.id } }] });
  });

  it("takes out what nobody opened, adds at the end, and never fills the class's own list", async () => {
    await answer(AVA, { answers: "WWW", skillId: shelf.goal.id });
    await answer(AVA, { answers: "WW", days: 9, skillId: shelf.before.id });
    await ready(give(await propose()));
    const [first, lesson] = await listGiven();
    await finish(first?.id ?? "", AVA);

    await expect(
      changeSchool(takeBackWork, { assignmentId: first?.id ?? "" }),
    ).resolves.toStrictEqual({ reason: "started", status: "refused" });

    await ready(changeSchool(takeBackWork, { assignmentId: lesson?.id ?? "" }));

    const add = (stop: StopToGive) =>
      changeSchool(addToPath, { assignmentId: first?.id ?? "", stop });

    const onSkill = (questions: readonly Item[], skillId: string) =>
      add({ itemIds: idsOf(questions), kind: "practice", skillId });

    const again = { kind: "lesson", lessonId: shelf.lesson.id } as const;

    // Two tabs put the same lesson back.
    const added = await Promise.all([add(again), add(again)]);

    expect(added.map(({ status }) => status).toSorted()).toStrictEqual(["ready", "refused"]);

    // A practice they still have to do isn't there twice, and one they did may come again.
    await expect(onSkill(shelf.onGoal, shelf.goal.id)).resolves.toStrictEqual({
      reason: "notThere",
      status: "refused",
    });

    await ready(onSkill(shelf.onBefore, shelf.before.id));

    const personId = school.personId(AVA);
    const { done, paths } = await ready(askSchool(seeStudentWork, { personId }));

    expect(paths[0]?.stops).toMatchObject([
      { isDone: true, kind: "practice" },
      { isDone: false, kind: "practice" },
      { isDone: false, kind: "lesson" },
      { isDone: false, kind: "practice" },
    ]);

    expect(done.some(({ assignmentId }) => assignmentId === first?.id)).toBe(true);

    await expect(ready(askSchool(seeClassWork, { classId }))).resolves.toMatchObject({
      paths: [{ classSubjectId, personIds: [personId] }],
      work: [],
    });
  });

  it("adds nothing to a path its student has left for another", async () => {
    await answer(AVA, { answers: "WWW", skillId: shelf.goal.id });
    await ready(give(await propose()));
    const old = await listGiven();

    for (const { id } of old) {
      // oxlint-disable-next-line no-await-in-loop -- One after the other, as she does them.
      await finish(id, AVA);
    }

    await ready(give(await propose()));

    // From a page that was open since before the second one.
    await expect(
      changeSchool(addToPath, {
        assignmentId: old[0]?.id ?? "",
        stop: { itemIds: idsOf(shelf.onBefore), kind: "practice", skillId: shelf.before.id },
      }),
    ).resolves.toStrictEqual({ reason: "notThere", status: "refused" });

    await expect(listGiven()).resolves.toHaveLength(old.length * 2);
  });

  it("offers a lesson once though it teaches both things, and has all a class lacks asked for", async () => {
    const [before, goal, ...others] = await Promise.all(
      Array.from({ length: 15 }, () => skillFixture()),
    );

    const [beforeId = "", goalId = ""] = [before?.id, goal?.id];
    await skillPrerequisiteFixture({ prerequisiteId: beforeId, skillId: goalId });

    for (const skillId of [beforeId, goalId]) {
      // oxlint-disable-next-line no-await-in-loop -- The lesson is the same.
      await lessonSkillFixture({ lessonId: shelf.lesson.id, skillId });
    }

    await answer(AVA, { answers: "RWRW", skillId: goalId });
    const { rows } = await propose({ personIds: [school.personId(AVA)], skillId: goalId });
    const [row] = rows;
    const keys = [...(row?.stops ?? []), ...(row?.more ?? [])].map(({ key }) => key);

    expect(keys.filter((key) => key === `lesson:${shelf.lesson.id}`)).toHaveLength(1);

    const skillIds = others.map(({ id }) => id);
    const asks = [{ age: 11, classSubjectId, gradeKey: "6", itemIds: [], skillIds }];

    expect(askForStops.input.safeParse({ asks }).success).toBe(true);
    await expect(askForMissing({ asks })).resolves.toMatchObject({ status: "ready" });

    await expect(
      school.within((db) =>
        db.$count(tables.schoolDues, inArray(tables.schoolDues.rowId, skillIds)),
      ),
    ).resolves.toBe(skillIds.length);
  });

  it("has what nobody wrote asked for once, from a topic the class follows", async () => {
    // Its 5th graders' own, of the same topic, is being written for younger readers.
    await school.within(async (db) => {
      await db.update(tables.schoolClasses).set({ gradeKeys: ["5", "6"] });

      await db
        .insert(tables.ownLessons)
        .values({
          gradeKey: "5",
          id: randomUUID(),
          isShared: true,
          itemId: items.second,
          language: "en",
          madeById: randomUUID(),
          stage: "children",
          subjectKey: "math",
          title: "For 5th grade",
        });
    });

    await answer(AVA, { answers: "WWW", skillId: shelf.bare.id });
    const { rows } = await propose();

    expect(rows[0]?.stops).toMatchObject([
      { itemId: items.second, kind: "lesson", state: "missing" },
      { itemIds: [], kind: "practice", state: "missing" },
    ]);

    await expect(askFor(items.second)).resolves.toMatchObject({ status: "ready" });
    await expect(askFor(items.second)).resolves.toMatchObject({ status: "ready" });

    const owed = await school.within((db) =>
      db.query.schoolDues.findMany({
        where: { OR: [{ kind: "writeOwnLesson" }, { rowId: shelf.bare.id }] },
      }),
    );

    expect(owed).toHaveLength(2);

    await expect(propose()).resolves.toMatchObject({
      rows: [{ stops: [{ state: "making" }, { state: "making" }] }],
    });

    const other = await writeItems();

    await expect(askFor(other.first)).resolves.toStrictEqual({
      reason: "notThere",
      status: "refused",
    });
  });

  it("teaches a skill this grade doesn't ask from the nearest one before it, never a later one", async () => {
    const curriculum = randomUUID();
    const grades = ["5", "7"];

    await loadTestCurriculum({
      curriculum,
      items: grades.map((grade) => ({ code: null, grade, id: `${curriculum}.${grade}` })),
    });

    const topics = await Promise.all(
      grades.map((gradeKey) => listGradeItems({ curriculum, gradeKey, subjectKey: "math" })),
    );

    const [before = "", after = ""] = topics.flat().map(({ id }) => id);
    await askInTopics([before, after]);
    await followCurriculum(school, { curriculum });
    await answer(AVA, { answers: "WWW", skillId: shelf.bare.id });
    const { rows } = await propose();

    expect(rows[0]?.stops[0]).toMatchObject({ itemId: before, kind: "lesson", state: "missing" });
  });

  it("keeps what a student said in another teacher's subject from this one", async () => {
    const { goal } = shelf;
    await answer(AVA, { answers: "WW", skillId: goal.id });
    const inScience = await answer(AVA, { answers: "WR", days: 1, skillId: goal.id });

    await school.within((db) =>
      db
        .update(tables.assignments)
        .set({ classSubjectId: school.subjectId("6A", "science") })
        .where(eq(tables.assignments.id, inScience.assignmentId)),
    );

    const personId = school.personId(AVA);
    const seen = await ready(askSchool(seeStudentSkill, { personId, skillId: goal.id }));

    expect(seen?.answers.map(({ isRight }) => isRight)).toStrictEqual([false, false]);
    expect(seen?.answers.some((one) => one.assignmentId === inScience.assignmentId)).toBe(false);

    const { done } = await ready(askSchool(seeStudentWork, { personId }));

    expect(done).toHaveLength(1);

    await school.signIn();
    const led = await ready(askSchool(seeStudentSkill, { personId, skillId: goal.id }));

    expect(led?.answers).toHaveLength(4);
  });

  it("shows one skill's last answers, the newest first", async () => {
    await answer(AVA, { answers: "RWWW", skillId: shelf.goal.id });
    const personId = school.personId(AVA);

    const seen = await ready(askSchool(seeStudentSkill, { personId, skillId: shelf.goal.id }));

    expect(seen).toMatchObject({ give: { classSubjectId, openGoalId: null }, level: "needsHand" });

    expect(seen?.answers.map(({ isRight }) => isRight)).toStrictEqual([false, false, false, true]);
  });
});
