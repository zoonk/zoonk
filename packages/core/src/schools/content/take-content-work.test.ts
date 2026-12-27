import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import {
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { parseIsoDay } from "@zoonk/utils/calendar-day";
import { afterEach, describe, expect, it } from "vitest";
import { endWriting } from "../../library/official-units/writing-rows";
import { followCurriculum, makeCurriculum } from "../_test-utils/followed-items";
import { classAt } from "../_test-utils/math-teacher";
import { makeOneSchool } from "../_test-utils/one-school";
import { writePlan } from "../_test-utils/written-item";
import { changeSharedLibrary } from "../access/shared-library";
import { workInSchool } from "../access/work-in-school";
import { type TakenWork, oweSchoolWork } from "../due/school-due";
import { listItemLessons } from "../library/item-lessons";
import { listItemPlans } from "../library/shared-items";
import { claimOwedContent } from "./claim-owed-content";
import { readContentState } from "./content-state";
import { getItemWait, listPiecesToCome } from "./get-item-wait";
import { beginWriting } from "./writing-run";

const NOW = new Date("2026-09-14T03:00:00Z");
const CLASS = { grade: "6", name: "6A", students: [["Ava", "Moss"]], subjects: ["math"] } as const;

/** One that pays, which a trial doesn't. */
const CONTRACT = {
  endsOn: "2099-12-31",
  people: 300,
  plan: "schoolAndLessons",
  price: {
    amount: 100_000,
    currency: "USD",
    payEveryMonths: null,
    payHow: "check",
    unit: "everyone",
  },
  startsOn: "2020-01-01",
} as const;

type School = Awaited<ReturnType<typeof makeOneSchool>>;

/** What a school owes for one row, as the sweep takes it. */
async function owe(
  { schoolId }: School,
  { kind, rowId }: Pick<TakenWork, "kind" | "rowId">,
): Promise<TakenWork> {
  await workInSchool(schoolId, ({ db: client }) =>
    oweSchoolWork(client, { dueAt: NOW, kind, rowId }),
  );

  return { kind, rowId, schoolId, tries: 1 };
}

const readDue = ({ schoolId }: School) => db.query.schoolDues.findMany({ where: { schoolId } });

const readRows = (itemIds: readonly string[]) =>
  db.query.contentWritings.findMany({
    orderBy: { createdAt: "asc" },
    where: { itemId: { in: [...itemIds] } },
  });

async function planOn(
  school: School,
  { classSubjectId, day, itemId }: { classSubjectId: string; day: string; itemId: string },
) {
  await school.within((client) =>
    client
      .insert(tables.classSessions)
      .values({ classSubjectId, day: parseIsoDay(day), itemIds: [itemId], state: "planned" })
      .returning()
      .then(foundRow),
  );
}

const claimRuns = (input: Parameters<typeof claimOwedContent>[0]) =>
  claimOwedContent(input).then(({ runs }) => runs);

/** Somebody plans a class of the item, and the sweep takes what it needs. */
async function planAndClaim(
  school: School,
  { classSubjectId, itemId }: { classSubjectId: string; itemId: string },
) {
  await planOn(school, { classSubjectId, day: "2026-10-01", itemId });
  const work = await owe(school, { kind: "writeItem", rowId: itemId });
  await claimRuns({ now: NOW, owed: [work] });
  return work;
}

/** Everything claimed is over, so the next test has every turn again. */
async function finishAll(itemIds: readonly string[]) {
  await db
    .update(tables.contentWritings)
    .set({ state: "written" })
    .where(matching.contentWritings({ itemId: { in: [...itemIds] } }));
}

describe("content schools need", () => {
  const made: string[] = [];

  async function curriculumOf(input?: Parameters<typeof makeCurriculum>[0]) {
    const found = await makeCurriculum(input);
    made.push(...found.itemIds);
    return found;
  }

  /** A school with one class whose math follows a curriculum nobody has written from. */
  async function openClass({
    contract = CONTRACT,
    ...input
  }: Parameters<typeof makeCurriculum>[0] &
    Pick<Parameters<typeof makeOneSchool>[0], "contract"> = {}) {
    const { curriculum, itemIds } = await curriculumOf(input);
    const school = await makeOneSchool({ classes: [CLASS], contract });
    return { classSubjectId: await followCurriculum(school, { curriculum }), itemIds, school };
  }

  afterEach(async () => {
    await finishAll(made);
  });

  it("writes a unit once for two schools that ask in the same second, and gives both the course", async () => {
    const { curriculum, itemIds } = await curriculumOf();

    const schools = [
      await makeOneSchool({ classes: [CLASS], contract: CONTRACT }),
      await makeOneSchool({ classes: [CLASS], contract: CONTRACT }),
    ];

    const owed = await Promise.all(
      schools.map(async (school) =>
        owe(school, {
          kind: "writeCourse",
          rowId: await followCurriculum(school, { curriculum, wantsCourse: true }),
        }),
      ),
    );

    const listWaiting = async () => {
      const dues = await Promise.all(schools.map((school) => readDue(school)));
      return dues.map((own) => own.map(({ kind }) => kind));
    };

    const runs = await Promise.all(owed.map((work) => claimRuns({ now: NOW, owed: [work] })));

    const unit = itemIds.slice(0, 5);

    expect(
      runs
        .flat()
        .map(({ itemId }) => itemId)
        .toSorted(),
    ).toStrictEqual(unit.toSorted());

    const rows = await readRows(itemIds);

    expect(rows).toHaveLength(10);
    expect(new Set(rows.map(({ subscriptionId }) => subscriptionId)).size).toBe(1);

    // Both wait for the one run.
    await expect(listWaiting()).resolves.toStrictEqual([["writeCourse"], ["writeCourse"]]);

    const framework = foundRow(
      await db.query.contentWritings.findFirst({ where: { itemId: unit[0] ?? "" } }),
    );

    const begun = await beginWriting(framework);
    const place = begun?.kind === "item" ? begun.place : null;

    const course = await courseFixture({ ...place, stage: "youngTeens" });

    const [{ id: chapterId }, lesson] = await Promise.all([
      libraryChapterFixture(),
      libraryLessonFixture({ contentStatus: "running" }),
    ]);

    await Promise.all([
      courseChapterFixture({ chapterId, courseId: course.id }),
      chapterLessonFixture({ chapterId, lessonId: lesson.id }),
    ]);

    // A course whose first lesson is still being written has nothing to open.
    await finishAll(unit);
    await Promise.all(owed.map((work) => claimRuns({ now: NOW, owed: [work] })));

    await expect(listWaiting()).resolves.toStrictEqual([["writeCourse"], ["writeCourse"]]);

    await db
      .update(tables.lessons)
      .set({ contentStatus: "completed" })
      .where(eq(tables.lessons.id, lesson.id));

    await Promise.all(owed.map((work) => claimRuns({ now: NOW, owed: [work] })));

    for (const school of schools) {
      // oxlint-disable-next-line no-await-in-loop -- Each opens a school of its own.
      await expect(readDue(school)).resolves.toStrictEqual([]);

      // oxlint-disable-next-line no-await-in-loop -- See above.
      await expect(
        school.within((client) =>
          client.query.classSubjects.findFirst({ columns: { grades: true } }).then(foundRow),
        ),
      ).resolves.toStrictEqual({ grades: [{ course: course.id, curriculum, grade: "6" }] });
    }
  });

  it("writes a whole year of one class a unit at a time, each before it's needed", async () => {
    const { classSubjectId, itemIds, school } = await openClass({ items: 12 });
    const work = await owe(school, { kind: "writeCourse", rowId: classSubjectId });

    const written: Record<number, number[]> = {};

    const look = async (taught: number) => {
      const runs = await claimRuns({ now: NOW, owed: [work] });
      await finishAll(itemIds);

      written[taught] = runs
        .map(({ itemId }) => itemIds.indexOf(itemId) + 1)
        .toSorted((a, b) => a - b);
    };

    await look(0);

    for (const [index, itemId] of itemIds.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- A year goes one class at a time.
      await planOn(school, {
        classSubjectId,
        day: `2026-10-${String(index + 1).padStart(2, "0")}`,
        itemId,
      });
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await look(index + 1);
    }

    expect(
      Object.fromEntries(Object.entries(written).filter(([, items]) => items.length > 0)),
    ).toStrictEqual({ 0: [1, 2, 3, 4, 5], 1: [6, 7, 8, 9, 10], 6: [11, 12] });
  });

  it("holds a contract's limit when forty classes ask in one afternoon, the soonest class first", async () => {
    const names = Array.from({ length: 40 }, (_, index) => `6-${index + 1}`);
    const curricula = await Promise.all([0, 1, 2].map(() => curriculumOf({ items: 5 })));
    const [first, second, third] = curricula;

    const school = await makeOneSchool({
      classes: names.map((name) => ({ grade: "6", name, students: [], subjects: ["math"] })),
      contract: CONTRACT,
    });

    // Three subjects between the forty: the third meets on Monday, the first on Friday.
    const days = [5, 3, 1];

    const owed: TakenWork[] = [];

    for (const [index, className] of names.entries()) {
      const at = index % 3;
      // oxlint-disable-next-line no-await-in-loop -- One school, one class at a time.
      const rowId = await followCurriculum(school, {
        className,
        curriculum: curricula[at]?.curriculum ?? "",
        meets: [classAt(days[at] ?? 1)],
      });

      // oxlint-disable-next-line no-await-in-loop -- See above.
      owed.push(await owe(school, { kind: "writeCourse", rowId }));
    }

    const contract = foundRow(
      await db.query.organizationContracts.findFirst({
        where: { organizationId: school.schoolId },
      }),
    );

    // Room for two units, forecast at $13.25 each.
    await db
      .update(tables.organizationContracts)
      .set({ contentUsd: 30 })
      .where(eq(tables.organizationContracts.id, contract.id));

    const runs = await claimRuns({ now: NOW, owed });

    expect(runs.map(({ itemId }) => itemId).toSorted()).toStrictEqual(
      [...(third?.itemIds ?? []), ...(second?.itemIds ?? [])].toSorted(),
    );

    await expect(readRows(first?.itemIds ?? [])).resolves.toStrictEqual([]);

    // A bigger limit opens the rest at the next look.
    await db
      .update(tables.organizationContracts)
      .set({ contentUsd: 40 })
      .where(eq(tables.organizationContracts.id, contract.id));

    await finishAll(made);

    await expect(claimRuns({ now: NOW, owed })).resolves.toHaveLength(5);
  });

  it("starts nothing once a plan is over, and lets what began be finished", async () => {
    const { classSubjectId, itemIds, school } = await openClass();
    const work = await owe(school, { kind: "writeCourse", rowId: classSubjectId });
    const [run] = await claimRuns({ now: NOW, owed: [work] });

    await db
      .update(tables.subscriptions)
      .set({ periodEnd: new Date(Date.now() - 1000) })
      .where(eq(tables.subscriptions.referenceId, school.schoolId));

    await planOn(school, { classSubjectId, day: "2026-10-01", itemId: itemIds[0] ?? "" });

    await expect(claimRuns({ now: NOW, owed: [work] })).resolves.toStrictEqual([]);
    await expect(readDue(school)).resolves.toHaveLength(1);

    await expect(
      beginWriting(run ?? { itemId: "", language: "", stage: null }),
    ).resolves.toMatchObject({
      code: "0",
      input: { country: null, grade: "Grade 6", minutes: 50, subject: "Mathematics" },
    });
  });

  it("writes what's planned, one at a time, for a plan that never holds a whole unit", async () => {
    const { classSubjectId, itemIds, school } = await openClass();
    const [first = ""] = itemIds;

    await db
      .update(tables.organizationContracts)
      .set({ contentUsd: 10 })
      .where(eq(tables.organizationContracts.organizationId, school.schoolId));

    await planOn(school, { classSubjectId, day: "2026-10-01", itemId: first });

    const owed = [
      await owe(school, { kind: "writeCourse", rowId: classSubjectId }),
      await owe(school, { kind: "writeItem", rowId: first }),
    ];

    await expect(claimRuns({ now: NOW, owed })).resolves.toMatchObject([{ itemId: first }]);
  });

  it("writes a teacher with no plan the one class they planned, and no lessons", async () => {
    const { classSubjectId, itemIds, school } = await openClass({ contract: null });
    const [, second = ""] = itemIds;
    await planOn(school, { classSubjectId, day: "2026-10-01", itemId: second });

    const owed = [
      await owe(school, { kind: "writeItem", rowId: second }),
      await owe(school, { kind: "writeCourse", rowId: classSubjectId }),
    ];

    const [run, ...others] = await claimRuns({ now: NOW, owed });

    expect(run?.itemId).toBe(second);
    expect(others).toStrictEqual([]);

    await expect(readRows(itemIds)).resolves.toMatchObject([
      { payer: "alone", piece: "classPlan", subscriptionId: null },
    ]);
  });

  it("leaves the pot to the other teachers once one had their share, and the item says its subject", async () => {
    const { curriculum, itemIds } = await curriculumOf();

    const school = await makeOneSchool({
      classes: [{ ...CLASS, subjects: ["math", "science"] }],
      contract: null,
    });

    await followCurriculum(school, { curriculum });
    const classSubjectId = school.subjectId("6A", "science");

    await school.within((client) =>
      client
        .update(tables.classSubjects)
        // Five minutes is a mistake in somebody's timetable, and what's written is for everyone.
        .set({
          grades: [{ curriculum, grade: "6" }],
          meets: [{ day: 1, ends: "09:05", starts: "09:00" }],
        })
        .where(eq(tables.classSubjects.id, classSubjectId))
        .returning()
        .then(foundRow),
    );

    const asked = itemIds.slice(0, 4);

    for (const [index, itemId] of asked.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- One school's rows, one at a time.
      await planOn(school, { classSubjectId, day: `2026-10-0${index + 1}`, itemId });
    }

    const owed = await Promise.all(asked.map((rowId) => owe(school, { kind: "writeItem", rowId })));

    await expect(claimRuns({ now: new Date(), owed })).resolves.toHaveLength(3);

    const rows = await readRows(itemIds);

    expect(rows.map(({ minutes, subjectKey }) => ({ minutes, subjectKey }))).toStrictEqual(
      Array.from({ length: 3 }, () => ({ minutes: 50, subjectKey: "math" })),
    );
  });

  it("says why there's nothing to give yet, and never promises what nobody will write", async () => {
    const { classSubjectId, itemIds, school } = await openClass();
    const [itemId = "", second = ""] = itemIds;

    const ask = (input: Partial<Parameters<typeof getItemWait>[0]> = {}) =>
      getItemWait({
        age: 11,
        isAsked: false,
        isShared: true,
        isWriting: false,
        itemId: second,
        language: "en",
        schoolId: school.schoolId,
        ...input,
      });

    await expect(ask()).resolves.toStrictEqual({ kind: "notWritten", opensOn: null });
    await expect(ask({ isAsked: true })).resolves.toStrictEqual({ kind: "writing" });
    await expect(ask({ age: 5 })).resolves.toStrictEqual({ kind: "tooYoung" });
    await expect(ask({ isShared: false })).resolves.toStrictEqual({ kind: "own" });

    await planAndClaim(school, { classSubjectId, itemId });

    await expect(ask({ itemId })).resolves.toStrictEqual({ kind: "writing" });

    const rows = await readRows([itemId]);
    await endWriting({ ids: rows.map(({ id }) => id), state: "stopped" });

    await expect(ask({ itemId })).resolves.toStrictEqual({ kind: "stopped" });

    await db
      .update(tables.organizationContracts)
      .set({ contentUsd: 0 })
      .where(eq(tables.organizationContracts.organizationId, school.schoolId));

    await expect(ask({ isAsked: true })).resolves.toStrictEqual({ kind: "noneLeft" });
  });

  it("never calls an item's lessons written while one of them isn't, and lets the others be used", async () => {
    const { classSubjectId, itemIds, school } = await openClass();
    const [itemId = ""] = itemIds;
    await planAndClaim(school, { classSubjectId, itemId });

    const lesson = await libraryLessonFixture({
      contentStatus: "completed",
      language: "en",
      stage: "youngTeens",
    });

    await libraryStepFixture({ lessonId: lesson.id });

    await changeSharedLibrary((client) =>
      client
        .insert(tables.curriculumItemLessons)
        .values({ checkedAt: NOW, itemId, lessonId: lesson.id, parts: ["one half"] })
        .returning()
        .then(foundRow),
    );

    const read = async () => {
      const state = await readContentState({
        itemIds: [itemId],
        language: "en",
        stage: "youngTeens",
      });

      return state.get(itemId)?.lessons;
    };

    await expect(read()).resolves.toBe("writing");

    await expect(listPiecesToCome({ age: 11, itemId, language: "en" })).resolves.toStrictEqual([
      "lessons",
    ]);

    await expect(listItemLessons(itemId)).resolves.toMatchObject([{ id: lesson.id }]);

    const rows = await readRows([itemId]);
    await endWriting({ ids: rows.map(({ id }) => id), state: "stopped" });

    await expect(read()).resolves.toBe("stopped");
  });

  /** What a class that follows one new item had claimed for it. */
  async function claimOne(isWriting: boolean, plan: "school" | "schoolAndLessons") {
    const {
      classSubjectId: rowId,
      itemIds,
      school,
    } = await openClass({ contract: { ...CONTRACT, plan }, isWriting, items: 1 });

    const work = await owe(school, { kind: "writeCourse", rowId });
    const [run] = await claimRuns({ now: NOW, owed: [work] });
    const rows = await readRows(itemIds);
    return { itemId: itemIds[0] ?? "", pieces: rows.map(({ piece }) => piece).toSorted(), run };
  }

  it("writes something to write for an item about writing and for no other, whatever the plan", async () => {
    const { pieces: math } = await claimOne(false, "schoolAndLessons");
    const { pieces: withLessons } = await claimOne(true, "schoolAndLessons");
    const { itemId, pieces, run } = await claimOne(true, "school");

    expect(math).toStrictEqual(["classPlan", "lessons"]);
    expect(withLessons).toStrictEqual(["classPlan", "lessons", "writingTask"]);
    expect(pieces).toStrictEqual(["classPlan", "writingTask"]);

    await expect(listPiecesToCome({ age: 11, itemId, language: "en" })).resolves.toStrictEqual([
      "writingTask",
    ]);

    // Its writer is told what each kind of text is read for at this age, in the class's language.
    const begun = run && (await beginWriting(run));

    expect(begun).toMatchObject({
      writingTask: {
        input: {
          readFor: [
            { kind: "story", points: [{ criterion: "What happens" }, {}, {}, {}] },
            { kind: "opinion", points: [{}, {}, {}, {}] },
            { kind: "report", points: [{}, {}, {}, {}] },
            { kind: "letter", points: [{}, {}, {}, {}] },
            { kind: "news", points: [{}, {}, {}, {}] },
            { kind: "poem", points: [{}, {}, {}, {}] },
          ],
          under: [],
        },
        schoolId: expect.any(String),
      },
    });
  });

  it("charges each piece of one item to the school that asked for it", async () => {
    const { curriculum, itemIds } = await curriculumOf();
    const [itemId = ""] = itemIds;

    const schools = [
      await makeOneSchool({ classes: [CLASS], contract: { ...CONTRACT, plan: "school" } }),
      await makeOneSchool({ classes: [CLASS], contract: CONTRACT }),
    ];

    for (const school of schools) {
      // oxlint-disable-next-line no-await-in-loop -- The second asks for what the first left.
      const classSubjectId = await followCurriculum(school, { curriculum });
      // oxlint-disable-next-line no-await-in-loop -- See above.
      await planAndClaim(school, { classSubjectId, itemId });
    }

    await expect(
      beginWriting({ itemId, language: "en", stage: "youngTeens" }),
    ).resolves.toMatchObject({
      classPlan: { schoolId: schools[0]?.schoolId },
      lessons: { schoolId: schools[1]?.schoolId },
    });
  });

  it("stops waiting for a class once somebody wrote it, or when it's from a school's own curriculum", async () => {
    const { classSubjectId, itemIds, school } = await openClass({ contract: null });
    const [itemId = ""] = itemIds;
    const work = await planAndClaim(school, { classSubjectId, itemId });

    await expect(readDue(school)).resolves.toHaveLength(1);

    await writePlan({ itemId });
    const [row] = await readRows([itemId]);
    await endWriting({ ids: [row?.id ?? ""], state: "written" });
    await claimRuns({ now: NOW, owed: [work] });

    await expect(readDue(school)).resolves.toStrictEqual([]);
    await expect(listItemPlans(itemId)).resolves.toHaveLength(1);

    const own = await owe(school, { kind: "writeItem", rowId: randomUUID() });

    await expect(claimRuns({ now: NOW, owed: [own] })).resolves.toStrictEqual([]);
    await expect(readDue(school)).resolves.toStrictEqual([]);
  });
});
