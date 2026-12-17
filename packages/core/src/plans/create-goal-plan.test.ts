import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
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
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getRequestProgressDateContext } from "../progress/get-request-date-context";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");

function mockClock(day: string) {
  vi.mocked(getRequestProgressDateContext).mockResolvedValue({
    currentDate: new Date(`${day}T00:00:00Z`),
    currentInstant: new Date(`${day}T12:00:00Z`),
    timeZone: "UTC",
  });
}

async function setup({ day = "2020-09-28" }: { day?: string } = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    phases: ["Basics", "Advanced"],
    skills: [{ lessons: 2 }, { lessons: 1 }, { lessons: 0, phase: 1, size: 4 }],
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

  afterEach(() => {
    vi.useRealTimers();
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
        prisma.skill.update({ data: { level }, where: { id: library.skills[index]?.id } }),
      ),
    );

    mockSession(user.id);
    mockClock("2020-09-28");

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const items = await prisma.planItem.findMany({ where: { kind: "lesson", planId: plan.id } });

    expect(items.map((item) => item.status)).toStrictEqual(["todo", "todo", "todo"]);
  });

  it("plans the graph's lessons in order with placeholders and phase checkpoints", async () => {
    const { goal, library, plan } = await setup();

    await expect(createGoalPath({ goalId: goal.id, graph: library.graph })).resolves.toStrictEqual({
      setupTasks: expect.any(Array),
      status: "created",
    });

    const items = await prisma.planItem.findMany({
      orderBy: { position: "asc" },
      where: { planId: plan.id },
    });

    expect(items.map((item) => [item.kind, item.lessonId !== null, item.skillId])).toStrictEqual([
      ["lesson", true, library.skills[0]?.id],
      ["lesson", true, library.skills[0]?.id],
      ["lesson", true, library.skills[1]?.id],
      ["boss", false, null],
      ["lesson", false, library.skills[2]?.id],
      ["boss", false, null],
    ]);

    const stored = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(stored.graph).toMatchObject({ skills: library.graph.skills });

    expect(stored.phases).toMatchObject([{ name: "Basics" }, { name: "Advanced" }]);
    expect(stored.inputsKey).toMatch(/^path:/u);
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
      prisma.chapterSkill.create({ data: { chapterId: planChapter.id, skillId: correlations.id } }),
    ]);

    await createGoalPath({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: "Explain entanglement", name: "Entanglement" }],
        skills: [described, correlations].map((skill) => ({
          area: null,
          lessons: 1,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
    });

    const items = await prisma.planItem.findMany({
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

    await createGoalPath({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: "Use Ohm's law", name: "Electricity" }],
        skills: [
          { area: null, lessons: 1, name: skill.name, phase: 0, skillId: skill.id, weight: null },
        ],
      },
    });

    const items = await prisma.planItem.findMany({ where: { kind: "lesson", planId: plan.id } });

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
        phases: [{ milestone: null, name: "Cells" }],
        skills: skills.map((skill, index) => ({
          area: "Biology",
          lessons: index + 1,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
    });

    const items = await prisma.planItem.findMany({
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

    const skillIds = await prisma.planItem.findMany({
      select: { skillId: true },
      where: { planId: plan.id },
    });

    expect(skillIds.map((item) => item.skillId)).not.toContain(unknown.skillId);
  });

  it("writes nothing when planning again changes nothing", async () => {
    const { goal, library, plan } = await setup();

    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const before = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });
    const items = await prisma.planItem.findMany({ where: { planId: plan.id } });

    await expect(createGoalPath({ goalId: goal.id, graph: library.graph })).resolves.toStrictEqual({
      setupTasks: expect.any(Array),
      status: "unchanged",
    });

    const after = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

    expect(after.version).toBe(before.version);
    expect(after.updatedAt).toStrictEqual(before.updatedAt);

    await expect(prisma.planItem.findMany({ where: { planId: plan.id } })).resolves.toStrictEqual(
      items,
    );

    const [first, ...rest] = library.graph.skills;
    const reordered = { ...library.graph, skills: [...rest, ...(first ? [first] : [])] };

    await expect(createGoalPath({ goalId: goal.id, graph: reordered })).resolves.toStrictEqual({
      setupTasks: expect.any(Array),
      status: "created",
    });

    const changed = await prisma.plan.findUniqueOrThrow({ where: { id: plan.id } });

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

    const items = await prisma.planItem.findMany({
      select: { completedAt: true, lessonId: true, status: true },
      where: { kind: "lesson", lessonId: { not: null }, planId: plan.id },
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

    expect(read?.phases.reduce((done, phase) => done + phase.lessonsDone, 0)).toBe(1);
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
      prisma.plan.findUniqueOrThrow({ select: { lessonsAskedAt: true }, where: { id: plan.id } }),
      prisma.followUp.findMany({
        select: { input: true },
        where: { kind: "prepareGoalLessons", userId: user.id },
      }),
    ]);

    expect(owed).toStrictEqual([
      { input: { goalId: goal.id, lessonsAskedAt: asked.lessonsAskedAt?.getTime() } },
    ]);
  });

  it("still asks for the next lessons when the first save is retried after it landed", async () => {
    const { goal, library, plan, user } = await setup();
    const [finished] = library.lessons;

    await learningEventFixture({
      contentIds: { lessonId: finished?.id ?? "" },
      endedAt: new Date("2020-09-28T09:00:00Z"),
      userId: user.id,
    });

    const findFirst = vi.spyOn(prisma.planItem, "findFirst");
    const lost = new Error("The connection dropped after the plan was saved");
    findFirst.mockRejectedValueOnce(lost);

    await expect(createGoalPath({ goalId: goal.id, graph: library.graph })).rejects.toBe(lost);

    findFirst.mockRestore();
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const [asked, owed] = await Promise.all([
      prisma.plan.findUniqueOrThrow({ select: { lessonsAskedAt: true }, where: { id: plan.id } }),
      prisma.followUp.count({ where: { kind: "prepareGoalLessons", userId: user.id } }),
    ]);

    expect(asked.lessonsAskedAt).toStrictEqual(expect.any(Date));
    expect(owed).toBe(1);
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
      graph: {
        phases: [{ milestone: "Can read a stock", name: "Basics" }],
        skills: [owning, holder, selling].map((skill) => ({
          area: null,
          lessons: 1,
          name: skill.name,
          phase: 0,
          skillId: skill.id,
          weight: null,
        })),
      },
    });

    const items = await prisma.planItem.findMany({
      orderBy: { position: "asc" },
      select: { lessonId: true, status: true },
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
      createGoalPath({ goalId: crypto.randomUUID(), graph: { phases: [], skills: [] } }),
    ).resolves.toStrictEqual({ setupTasks: [], status: "notFound" });
  });
});

describe(getGoalPath, () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("says a plan isn't ready while the planner hasn't built it", async () => {
    const { goal } = await setup();
    const result = await getGoalPath(goal.id);

    expect(result.status === "ready" && result.plan).toMatchObject({ phases: [], ready: false });
  });

  it("shows every phase and the current chapter", async () => {
    const { goal, library } = await setup();
    await createGoalPath({ goalId: goal.id, graph: library.graph });

    const result = await getGoalPath(goal.id);

    expect(result.status).toBe("ready");

    const plan = result.status === "ready" ? result.plan : null;

    expect(plan).toMatchObject({ currentPhase: 0, ready: true });

    expect(
      plan?.phases.map((phase) => [phase.name, phase.state, phase.lessonsTotal]),
    ).toStrictEqual([
      ["Basics", "current", 3],
      ["Advanced", "upcoming", 4],
    ]);

    expect(plan?.phases[0]?.chapters).toStrictEqual([
      {
        cells: ["next", "todo", "todo"],
        chapterId: library.chapters[0]?.id,
        deeper: false,
        far: false,
        lessonsDone: 0,
        lessonsTotal: 3,
        skillId: null,
        skills: [],
        state: "current",
        testedOut: false,
        title: library.chapters[0]?.title,
        unitCall: null,
        writing: false,
      },
    ]);

    expect(
      plan?.phases[1]?.chapters.map((chapter) => [chapter.state, chapter.writing]),
    ).toStrictEqual([["upcoming", true]]);
  });
});
