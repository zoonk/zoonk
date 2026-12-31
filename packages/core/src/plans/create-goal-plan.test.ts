import { db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import {
  chapterSkillFixture,
  courseChapterFixture,
  libraryChapterFixture,
} from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture, skillPrerequisiteFixture } from "@zoonk/testing/fixtures/skills";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { mockProgressDay } from "../_test-utils/progress-day";
import { pick } from "../stops/_test-utils/path-goal";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");

function mockClock(day: string) {
  mockProgressDay(new Date(`${day}T12:00:00Z`));
}

async function setup({ day = "2020-09-28" }: { day?: string } = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics", "Advanced"],
    skills: [{ lessons: 2 }, { lessons: 1 }, { lessons: 0, round: 1, size: 4 }],
  });

  const { goal, plan } = await unplannedGoalFixture({
    details: { answered: [] },
    settings: { startDate: day },
    userId: user.id,
  });

  mockSession(user.id);
  mockClock(day);

  return { goal, library, plan, user };
}

async function teachingLesson(chapterId: string, position: number, skillIds: string[]) {
  const created = await libraryLessonFixture({ estimatedMinutes: 4, homeChapterId: chapterId });

  await Promise.all([
    chapterLessonFixture({ chapterId, lessonId: created.id, position }),
    ...skillIds.map((skillId) => lessonSkillFixture({ lessonId: created.id, skillId })),
  ]);

  return created;
}

describe(createGoalPath, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  it("tests out nothing from the stated level alone when placement ended before the plan", async () => {
    const user = await userFixture();
    const library = await planLibraryFixture({ skills: [{ lessons: 2 }, { lessons: 1 }] });

    const { goal, plan } = await unplannedGoalFixture({
      details: { answered: ["level", "placement"], level: "intermediate" },
      settings: { startDate: "2020-09-28" },
      userId: user.id,
    });

    await Promise.all(
      (["beginner", "intermediate"] as const).map((level, index) =>
        db
          .update(tables.skills)
          .set({ level })
          .where(eq(tables.skills.id, foundRow(library.skills[index]).id))
          .returning()
          .then(foundRow),
      ),
    );

    mockSession(user.id);
    mockClock("2020-09-28");

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const items = await db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } });

    expect(items.map((item) => item.status)).toStrictEqual(["todo", "todo", "todo"]);
  });

  it("plans the graph's lessons in order with placeholders, in stages of blocks", async () => {
    const { goal, library, plan } = await setup();

    await expect(createGoalPath({ goalId: goal.id, graph: library.graph })).resolves.toStrictEqual({
      setupTasks: expect.any(Array),
      status: "created",
    });

    const items = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { planId: plan.id },
    });

    expect(items.map((item) => [item.kind, item.lessonId !== null, item.skillId])).toStrictEqual([
      ["lesson", true, library.skills[0]?.id],
      ["lesson", true, library.skills[0]?.id],
      ["lesson", true, library.skills[1]?.id],
      ["lesson", false, library.skills[2]?.id],
      ["boss", false, null],
    ]);

    const stored = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(stored.graph).toMatchObject({ skills: library.graph.skills });
    expect(stored.inputsKey).toMatch(/^stages:/u);
  });

  it("keeps two courses' same-title lessons unless they teach the same skill", async () => {
    const { goal, plan } = await setup();

    const [portuguese, english, inferPortuguese, inferEnglish, connectives] = await Promise.all([
      skillFixture({ name: `Read Portuguese ${crypto.randomUUID()}` }),
      skillFixture({ name: `Read English ${crypto.randomUUID()}` }),
      skillFixture({ name: `Infer in Portuguese ${crypto.randomUUID()}` }),
      skillFixture({ name: `Infer in English ${crypto.randomUUID()}` }),
      skillFixture({ name: `Link ideas ${crypto.randomUUID()}` }),
    ]);

    const subjects = [
      { infer: inferPortuguese, subject: portuguese },
      { infer: inferEnglish, subject: english },
    ];

    await Promise.all(
      subjects.map(async ({ infer, subject }) => {
        const course = await courseFixture();
        const chapter = await libraryChapterFixture({ homeCourseId: course.id });

        const [inference, linking] = await Promise.all([
          libraryLessonFixture({ homeChapterId: chapter.id, title: "Textual inference" }),
          libraryLessonFixture({ homeChapterId: chapter.id, title: "Connectives" }),
        ]);

        await Promise.all([
          courseChapterFixture({ chapterId: chapter.id, courseId: course.id }),
          chapterSkillFixture({ chapterId: chapter.id, skillId: subject.id }),
          chapterLessonFixture({ chapterId: chapter.id, lessonId: inference.id, position: 0 }),
          chapterLessonFixture({ chapterId: chapter.id, lessonId: linking.id, position: 1 }),
          lessonSkillFixture({ lessonId: inference.id, skillId: infer.id }),
          lessonSkillFixture({ lessonId: linking.id, skillId: connectives.id }),
        ]);
      }),
    );

    await createGoalPath({
      goalId: goal.id,
      graph: {
        skills: plannedSkills([portuguese, english].map((skill) => ({ ...skill, lessons: 2 }))),
      },
    });

    const items = await db.query.planItems.findMany({
      where: { lessonId: { isNotNull: true }, planId: plan.id },
    });

    expect(items.map((item) => item.titleSnapshot).toSorted()).toStrictEqual([
      "Connectives",
      "Textual inference",
      "Textual inference",
    ]);
  });

  it("never shows a lesson another course made first as its own chapter next to this plan's", async () => {
    const { goal, plan } = await setup();

    const [otherCourseChapter, planChapter, described, correlations] = await Promise.all([
      libraryChapterFixture({ title: "Entanglement" }),
      libraryChapterFixture({ title: "Entanglement and distant correlations" }),
      skillFixture({ name: `Describe entanglement ${crypto.randomUUID()}` }),
      skillFixture({ name: `Compare correlations ${crypto.randomUUID()}` }),
    ]);

    const [shared, own] = await Promise.all([
      libraryLessonFixture({ estimatedMinutes: 3, homeChapterId: otherCourseChapter.id }),
      libraryLessonFixture({ estimatedMinutes: 3, homeChapterId: planChapter.id }),
    ]);

    await Promise.all([
      chapterLessonFixture({ chapterId: otherCourseChapter.id, lessonId: shared.id, position: 0 }),
      chapterLessonFixture({ chapterId: planChapter.id, lessonId: shared.id, position: 0 }),
      chapterLessonFixture({ chapterId: planChapter.id, lessonId: own.id, position: 1 }),
      lessonSkillFixture({ lessonId: shared.id, skillId: described.id }),
      lessonSkillFixture({ lessonId: own.id, skillId: correlations.id }),
      db
        .insert(tables.chapterSkills)
        .values({ chapterId: planChapter.id, skillId: correlations.id }),
    ]);

    await createGoalPath({
      goalId: goal.id,
      graph: { skills: plannedSkills([described, correlations]) },
    });

    const items = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: plan.id },
    });

    expect(items.map((item) => [item.lessonId, item.chapterId])).toStrictEqual([
      [shared.id, planChapter.id],
      [own.id, planChapter.id],
    ]);
  });

  it("plans a skill the graph lists no course for from the goal's own course", async () => {
    const user = await userFixture();

    const [physics, enem, skill] = await Promise.all([
      courseFixture({ title: "Physics" }),
      courseFixture({ title: "ENEM" }),
      skillFixture({ name: `Apply Ohm's law ${crypto.randomUUID()}` }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({
      primaryCourseId: enem.id,
      settings: { startDate: "2020-09-28" },
      userId: user.id,
    });

    mockSession(user.id);
    mockClock("2020-09-28");

    const taught = await Promise.all(
      [physics, enem].map(async (course) => {
        const chapter = await libraryChapterFixture({ title: `${course.title} electricity` });

        const lesson = await libraryLessonFixture({
          estimatedMinutes: 3,
          homeChapterId: chapter.id,
        });

        await Promise.all([
          courseChapterFixture({ chapterId: chapter.id, courseId: course.id, position: 0 }),
          chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position: 0 }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ]);

        return lesson;
      }),
    );

    await createGoalPath({ goalId: goal.id, graph: { skills: plannedSkills([skill]) } });

    const items = await db.query.planItems.findMany({ where: { kind: "lesson", planId: plan.id } });

    expect(items.map((item) => item.lessonId)).toStrictEqual([taught[1]?.id]);
  });

  it("gives each skill of a chapter tagged with several its own run of the lessons", async () => {
    const user = await userFixture();

    const [chapter, ...skills] = await Promise.all([
      libraryChapterFixture({ title: "Cells" }),
      skillFixture({ name: "Explain the cell theory" }),
      skillFixture({ name: "Tell organelles apart" }),
      skillFixture({ name: "Compare cell types" }),
    ]);

    const lessons = await Promise.all(
      Array.from({ length: 6 }, (_, index) =>
        libraryLessonFixture({
          estimatedMinutes: 3,
          homeChapterId: chapter.id,
          title: `Cells ${index + 1}`,
        }),
      ),
    );

    await Promise.all([
      ...skills.map((skill) => chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id })),
      ...lessons.map((lesson, position) =>
        chapterLessonFixture({ chapterId: chapter.id, lessonId: lesson.id, position }),
      ),
    ]);

    const { goal, plan } = await unplannedGoalFixture({
      settings: { startDate: "2020-09-28" },
      userId: user.id,
    });

    mockSession(user.id);
    mockClock("2020-09-28");

    await createGoalPath({
      goalId: goal.id,
      graph: {
        skills: plannedSkills(
          skills.map((skill, index) => ({ ...skill, area: "Biology", lessons: index + 1 })),
        ),
      },
    });

    const items = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: plan.id },
    });

    expect(items.map((item) => [item.lessonId, item.skillId])).toStrictEqual([
      [lessons[0]?.id, skills[0]?.id],
      [lessons[1]?.id, skills[1]?.id],
      [lessons[2]?.id, skills[1]?.id],
      [lessons[3]?.id, skills[2]?.id],
      [lessons[4]?.id, skills[2]?.id],
      [lessons[5]?.id, skills[2]?.id],
    ]);
  });

  it("leaves out skills the Library doesn't have", async () => {
    const { goal, library, plan } = await setup();

    const unknown = {
      ...library.graph.skills[0],
      skillId: crypto.randomUUID(),
    } as (typeof library.graph.skills)[number];

    await createGoalPath({
      goalId: goal.id,
      graph: { ...library.graph, skills: [unknown, ...library.graph.skills] },
    });

    const skillIds = await db.query.planItems.findMany({
      columns: { skillId: true },
      where: { planId: plan.id },
    });

    expect(skillIds.map((item) => item.skillId)).not.toContain(unknown.skillId);
  });

  it("writes nothing when planning again changes nothing", async () => {
    const { goal, library, plan } = await setup();

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const before = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    const items = await db.query.planItems.findMany({ where: { planId: plan.id } });

    await expect(createGoalPath({ goalId: goal.id, graph: library.graph })).resolves.toStrictEqual({
      setupTasks: expect.any(Array),
      status: "unchanged",
    });

    const after = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(after.version).toBe(before.version);
    expect(after.updatedAt).toStrictEqual(before.updatedAt);

    await expect(
      db.query.planItems.findMany({ where: { planId: plan.id } }),
    ).resolves.toStrictEqual(items);

    const [first, ...rest] = library.graph.skills;
    const reordered = { ...library.graph, skills: [...rest, ...(first ? [first] : [])] };

    await expect(createGoalPath({ goalId: goal.id, graph: reordered })).resolves.toStrictEqual({
      setupTasks: expect.any(Array),
      status: "created",
    });

    const changed = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));

    expect(changed.version).toBe(before.version + 1);
  });

  it("checks off a lesson the learner finished before the plan existed, from when it ended", async () => {
    const { goal, library, plan, user } = await setup();
    const [finished] = library.lessons;
    const endedAt = new Date("2020-09-28T09:00:00Z");

    if (!finished) {
      throw new Error("The library has no lessons.");
    }

    await learningEventFixture({ contentIds: { lessonId: finished.id }, endedAt, userId: user.id });
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const items = await db.query.planItems.findMany({
      columns: { completedAt: true, lessonId: true, status: true },
      where: { kind: "lesson", lessonId: { isNotNull: true }, planId: plan.id },
    });

    expect(items).toHaveLength(library.lessons.length);

    expect(items.find((item) => item.lessonId === finished.id)).toStrictEqual({
      completedAt: endedAt,
      lessonId: finished.id,
      status: "done",
    });

    expect(
      items.filter((item) => item.lessonId !== finished.id).map((item) => item.status),
    ).toStrictEqual(["todo", "todo"]);

    // What the plan reads: the lesson checked on today, and counted as done.
    const result = await getGoalPath(goal.id);
    const read = result.status === "ready" ? result.plan : null;

    expect(read?.numbers).toMatchObject({ known: 0, studied: 1 });
  });

  it("asks for the next lessons when lesson 1 was finished before the plan existed", async () => {
    const { goal, library, plan, user } = await setup();
    const [finished] = library.lessons;

    await learningEventFixture({
      contentIds: { lessonId: finished?.id ?? "" },
      endedAt: new Date("2020-09-28T09:00:00Z"),
      userId: user.id,
    });

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const [asked, owed] = await Promise.all([
      db.query.plans
        .findFirst({ columns: { lessonsAskedAt: true }, where: { id: plan.id } })
        .then(foundRow),
      db.query.followUps.findMany({
        columns: { input: true },
        where: { kind: "prepareGoalLessons", userId: user.id },
      }),
    ]);

    expect(owed).toStrictEqual([
      { input: { goalId: goal.id, lessonsAskedAt: asked.lessonsAskedAt?.getTime() } },
    ]);
  });

  it("goes on with the chapter of a lesson the learner finished before the plan existed", async () => {
    const user = await userFixture();

    const [first, other, third] = await Promise.all(
      ["Owning a share", "Profits", "Voting"].map((title) => libraryChapterFixture({ title })),
    );

    const [owning, holder, selling] = await Promise.all(
      ["Owning", "Being a holder", "Selling"].map((name) => skillFixture({ name })),
    );

    if (!first || !other || !third || !owning || !holder || !selling) {
      throw new Error("Expected the guest's chapters and skills.");
    }

    const [finished, profits, voting, next] = await Promise.all([
      teachingLesson(first.id, 0, [owning.id, holder.id]),
      teachingLesson(other.id, 0, [owning.id]),
      teachingLesson(third.id, 0, [holder.id]),
      teachingLesson(first.id, 1, [selling.id]),
      skillPrerequisiteFixture({ prerequisiteId: holder.id, skillId: selling.id }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({
      settings: { startDate: "2020-09-28" },
      userId: user.id,
    });

    mockSession(user.id);
    mockClock("2020-09-28");

    await learningEventFixture({
      contentIds: { lessonId: finished?.id ?? "" },
      endedAt: new Date("2020-09-28T09:00:00Z"),
      userId: user.id,
    });

    await createGoalPath({
      goalId: goal.id,
      graph: { skills: plannedSkills([owning, holder, selling]) },
    });

    const items = await db.query.planItems.findMany({
      columns: { lessonId: true, status: true },
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: plan.id },
    });

    expect(items.find((item) => item.lessonId === finished?.id)?.status).toBe("done");

    expect(items.flatMap((item) => (item.status === "todo" ? [item.lessonId] : []))).toStrictEqual([
      next?.id,
      profits?.id,
      voting?.id,
    ]);
  });

  it("reports a goal that doesn't exist", async () => {
    await expect(
      createGoalPath({ goalId: crypto.randomUUID(), graph: { skills: [] } }),
    ).resolves.toStrictEqual({ setupTasks: [], status: "notFound" });
  });
});

describe(getGoalPath, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  it("says a plan isn't ready while the planner hasn't built it", async () => {
    const { goal } = await setup();
    const result = await getGoalPath(goal.id);

    expect(result.status === "ready" && result.plan).toMatchObject({ ready: false, stages: [] });
  });

  it("shows the plan's stages and the current chapter", async () => {
    const { goal, library } = await setup();
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const result = await getGoalPath(goal.id);
    const plan = result.status === "ready" ? result.plan : null;

    expect(plan).toMatchObject({
      ready: true,
      stages: [
        { lessonsDone: 0, lessonsTotal: 2, number: 1, state: "current" },
        { lessonsDone: 0, lessonsTotal: 1, number: 2, state: "upcoming" },
        { lessonsDone: 0, lessonsTotal: 4, number: 3, state: "upcoming" },
      ],
    });

    const { id, title } = pick(library.chapters, 0);

    expect(plan?.stages.flatMap(({ chapters }) => chapters)).toMatchObject([
      { chapterId: id, lessonsTotal: 2, state: "current", title },
      { chapterId: id, lessonsTotal: 1, state: "upcoming", title },
      { chapterId: null, lessonsTotal: 4, state: "upcoming", writing: true },
    ]);
  });
});
