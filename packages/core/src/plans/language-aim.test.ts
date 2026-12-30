import { db, eq, foundRow, tables } from "@zoonk/db";
import {
  goalFixture,
  plannedSkills as graphSkills,
  planFixture,
  planItemFixture,
} from "@zoonk/testing/fixtures/goals";
import { chapterSkillFixture } from "@zoonk/testing/fixtures/library-chapters";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { italianCourseFixture } from "../goals/_test-utils/opening-course";
import { planRequest } from "../lesson-questions/_test-utils/plan-request";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { findLanguageResolver } from "./_utils/language-requests";
import { loadPlanContext } from "./_utils/plan-context";
import { addBackToPlan } from "./add-back-to-plan";
import { changeGoalPath } from "./change-goal-plan";
import { createGoalPath } from "./create-goal-plan";
import { getGoalPath } from "./get-goal-plan";
import { decidePathChange } from "./path/decide-path-change";
import { refreshGoalPath } from "./refresh-goal-path";

/** New language plans stop at their aim; plans laid out before that rule have no setting. */
const NEW_PLAN = { stopsAtAim: true };
const OLDER_PLAN = {};

async function setup(details: Record<string, unknown>, settings: Record<string, unknown>) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    rounds: ["Basics"],
    skills: [
      { area: "Italiano", lessons: 0, level: "beginner", size: 4 },
      { area: "Italiano", lessons: 0, level: "beginner", size: 4 },
      { area: "Italiano", lessons: 0, level: "intermediate", size: 4 },
      { area: "Italiano", lessons: 0, level: "advanced", size: 4 },
    ],
  });

  const { goal, plan } = await unplannedGoalFixture({
    details,
    kind: "language",
    settings: { startDate: "2020-09-28", ...settings },
    targetLanguage: "it",
    userId: user.id,
  });

  await createGoalPath({ goalId: goal.id, graph: library.graph });
  mockSession(user.id);

  const [trip, everyday, work, fluent] = library.graph.skills.map((skill) => skill.skillId);
  return { goal, plan, skills: { everyday, fluent, trip, work } };
}

async function plannedSkills(planId: string): Promise<Set<string | null>> {
  const items = await db.query.planItems.findMany({ where: { planId } });
  return new Set(items.flatMap((item) => (item.skillId ? [item.skillId] : [])));
}

describe("a language goal's aim", () => {
  it("plans only the situations up to the aim, and a higher aim brings the next ones in", async () => {
    const { goal, plan, skills } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);

    const trip = await plannedSkills(plan.id);

    expect(trip).toContain(skills.trip);
    expect(trip).not.toContain(skills.work);
    expect(trip).not.toContain(skills.fluent);

    const result = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ aim: "B1", kind: "setAim" }] },
    });

    expect(result).toMatchObject({ change: { canUndo: true }, status: "applied" });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ details: { level: "none", targetScore: "B1" } });

    const everyday = await plannedSkills(plan.id);

    expect(everyday).toContain(skills.work);
    expect(everyday).not.toContain(skills.fluent);
  });

  it("aims a trip past a learner who studied it before, so the plan starts at their level", async () => {
    const { plan, skills } = await setup(
      { level: "intermediate", reason: "travel", targetScore: "A2" },
      NEW_PLAN,
    );

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.work);
    expect(planned).not.toContain(skills.trip);
    expect(planned).not.toContain(skills.everyday);
    expect(planned).not.toContain(skills.fluent);

    await expect(getGoalPath(plan.goalId)).resolves.toMatchObject({
      plan: { languageAim: { aim: "B2", label: "B2" } },
    });
  });

  it("plans an aim set at the learner's level as the next one, as the plan reads it after", async () => {
    const { goal, plan, skills } = await setup(
      { level: "intermediate", targetScore: "B2" },
      NEW_PLAN,
    );

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ aim: "A2", kind: "setAim" }] },
    });

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.work);
    expect(planned).not.toContain(skills.trip);

    await expect(getGoalPath(goal.id)).resolves.toMatchObject({
      plan: { languageAim: { aim: "B2" } },
    });
  });

  it("starts a learner who knows a few things (the basics) at A1", async () => {
    const { plan, skills } = await setup({ level: "basic", targetScore: "B1" }, NEW_PLAN);

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.trip);
    expect(planned).toContain(skills.everyday);
  });

  it("starts a learner who holds a simple conversation at the band's A2 situations, and brings one back when they ask", async () => {
    const { goal, plan, skills } = await setup(
      { level: "conversational", targetScore: "B1" },
      NEW_PLAN,
    );

    await expect(plannedSkills(plan.id)).resolves.toStrictEqual(
      new Set([skills.everyday, skills.work]),
    );

    const view = await getGoalPath(goal.id);

    const [passed] = view.status === "ready" ? view.plan.skipped.rows : [];

    expect(passed).toMatchObject({ kind: "basic", lessons: 4 });

    await db
      .update(tables.skills)
      .set({ cefrLevel: "A2" })
      .where(eq(tables.skills.id, skills.everyday ?? ""));

    await addBackToPlan({ goalId: goal.id, key: passed?.key ?? "" });

    const [first] = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: plan.id },
    });

    expect(first?.skillId).toBe(skills.trip);

    // The easier one doesn't lower the level the plan shows.
    await expect(
      db.query.plans.findFirst({ columns: { settings: true }, where: { id: plan.id } }),
    ).resolves.toMatchObject({ settings: { levelReached: "A2" } });
  });

  it("keeps the first lesson a learner past A1 was given, whatever their goal then adds to its chapter", async () => {
    const pair = { language: "pt", targetLanguage: "it" };

    const { chapters, course } = await italianCourseFixture({
      levels: ["A1", "A2", "A1", "A2", "A2", "A1"],
    });

    const pharmacy = chapters[3];
    const lessonId = pharmacy?.lessons[0]?.id ?? "";
    const user = await userFixture();

    // The first layout comes before the goal has its course, with the opening's topic leading.
    const goal = await goalFixture({
      ...pair,
      details: { level: "conversational", targetScore: "B1" },
      kind: "language",
      openingLessonId: lessonId,
      userId: user.id,
    });

    const ordered = [pharmacy, ...chapters.filter((chapter) => chapter !== pharmacy)];

    const plan = await planFixture({
      goalId: goal.id,
      graph: {
        skills: graphSkills(
          ordered.flatMap((chapter) =>
            chapter
              ? [{ ...chapter.skill, area: "Italiano", courseIds: [course.id], lessons: 2 }]
              : [],
          ),
        ),
      },
      inputsKey: null,
    });

    const readFirst = async () => {
      await refreshGoalPath({ goalId: goal.id });

      const items = await db.query.planItems.findMany({
        orderBy: { position: "asc" },
        where: { kind: "lesson", planId: plan.id },
      });

      return items[0]?.lessonId;
    };

    await expect(readFirst()).resolves.toBe(lessonId);

    const easy = await skillFixture({ ...pair, cefrLevel: "A1", level: "beginner" });
    await chapterSkillFixture({ chapterId: pharmacy?.chapter.id ?? "", skillId: easy.id });
    await db.update(tables.plans).set({ inputsKey: null }).where(eq(tables.plans.id, plan.id));

    await expect(readFirst()).resolves.toBe(lessonId);
  });

  it("gives a learner past A1 every chapter from their start on and none before it, whatever topics they share", async () => {
    const pair = { language: "pt", targetLanguage: "it" };

    const { chapters, course } = await italianCourseFixture({
      lessons: 4,
      levels: ["A1", "A1", "A1", "A2", "A2", "A2", "A2"],
    });

    const [meeting, cafe, street, weekend, bar, date, hotel] = chapters.map((entry) => ({
      id: entry.chapter.id,
      lessons: entry.lessons,
      skill: entry.skill,
      title: entry.chapter.title,
    }));

    // The café is taught before the start, and again twice after it.
    await Promise.all(
      [bar, hotel].map((chapter) =>
        chapterSkillFixture({ chapterId: chapter?.id ?? "", skillId: cafe?.skill.id ?? "" }),
      ),
    );

    const user = await userFixture();

    const { goal, plan } = await unplannedGoalFixture({
      ...pair,
      details: { level: "conversational", targetScore: "A2" },
      kind: "language",
      primaryCourseId: course.id,
      settings: NEW_PLAN,
      userId: user.id,
    });

    await createGoalPath({
      goalId: goal.id,
      graph: {
        skills: graphSkills(
          [meeting, cafe, street, weekend, date].flatMap((chapter) =>
            chapter
              ? [{ ...chapter.skill, area: "Italiano", courseIds: [course.id], lessons: 4 }]
              : [],
          ),
        ),
      },
    });

    mockSession(user.id);

    await planItemFixture({
      chapterId: meeting?.id,
      completedAt: new Date(),
      lessonId: meeting?.lessons[0]?.id,
      planId: plan.id,
      skillId: meeting?.skill.id,
      status: "done",
    });

    const readAhead = async () => {
      const items = await db.query.planItems.findMany({
        orderBy: { position: "asc" },
        where: { kind: "lesson", planId: plan.id, status: "todo" },
      });

      return items.map((item) => item.chapterId);
    };

    const readSkipped = async () => {
      const view = await getGoalPath(goal.id);
      return view.status === "ready" ? view.plan.skipped.rows : [];
    };

    const whole = (...ahead: (typeof cafe)[]) =>
      ahead.flatMap((chapter) => Array.from({ length: 4 }, () => chapter?.id));

    await expect(readAhead()).resolves.toStrictEqual(whole(weekend, bar, date, hotel));

    const skipped = await readSkipped();

    expect(skipped.map((row) => row.key)).toStrictEqual(
      [meeting, cafe, street].map((chapter) => `start:${chapter?.id}`),
    );

    // The plan shows the chapter they began as studied, so what's left of it goes by its next lesson.
    expect(skipped.map((row) => row.title)).toStrictEqual([
      meeting?.lessons[1]?.title,
      cafe?.title,
      street?.title,
    ]);

    await addBackToPlan({ goalId: goal.id, key: `start:${cafe?.id}` });
    await refreshGoalPath({ goalId: goal.id });

    await expect(readAhead()).resolves.toStrictEqual(whole(cafe, weekend, bar, date, hotel));

    const left = await readSkipped();

    expect(left.map((row) => row.key)).toStrictEqual(
      [meeting, street].map((chapter) => `start:${chapter?.id}`),
    );

    // One added back in the middle of a chapter waits for it, whose first lesson is only open.
    const underWay = foundRow(
      await db.query.planItems.findFirst({
        orderBy: { position: "asc" },
        where: { kind: "lesson", planId: plan.id, status: "todo" },
      }),
    );

    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });

    await studySessionBlockFixture({
      payload: { planItemId: underWay.id },
      sessionId: session.id,
      startedAt: new Date(),
      status: "active",
    });

    await addBackToPlan({ goalId: goal.id, key: `start:${street?.id}` });

    await expect(readAhead()).resolves.toStrictEqual(
      whole(cafe, street, weekend, bar, date, hotel),
    );

    await db
      .update(tables.planItems)
      .set({ completedAt: new Date(), status: "done" })
      .where(eq(tables.planItems.id, underWay.id));

    await addBackToPlan({ goalId: goal.id, key: `start:${meeting?.id}` });

    await expect(readAhead()).resolves.toStrictEqual([
      ...whole(cafe).slice(1),
      ...whole(meeting).slice(1),
      ...whole(street, weekend, bar, date, hotel),
    ]);
  });

  it("puts everything before their start first when they'd rather begin there", async () => {
    const { goal, plan, skills } = await setup(
      { level: "conversational", targetScore: "B1" },
      NEW_PLAN,
    );

    const context = foundRow((await loadPlanContext({ goal })) ?? undefined);
    const resolve = findLanguageResolver({ goalKind: "language", kind: "startLevelBelow" });

    const facts = {
      context,
      movedPapers: [],
      paperDays: () => Promise.resolve([]),
      targetDate: null,
    };

    const resolved = await resolve?.(facts, planRequest({ kind: "startLevelBelow" }));

    const operations = resolved && "operation" in resolved ? [resolved.operation] : [];
    await changeGoalPath({ goalId: goal.id, input: { operations } });

    const items = await db.query.planItems.findMany({
      orderBy: { position: "asc" },
      where: { kind: "lesson", planId: plan.id },
    });

    expect([...new Set(items.map((item) => item.skillId))]).toStrictEqual([
      skills.trip,
      skills.everyday,
      skills.work,
    ]);
  });

  it("starts at the learner's level before they say what they aim for", async () => {
    const { plan, skills } = await setup({ level: "intermediate" }, NEW_PLAN);

    await expect(plannedSkills(plan.id)).resolves.toStrictEqual(
      new Set([skills.work, skills.fluent]),
    );
  });

  it("puts the aim back when the learner undoes its change", async () => {
    const { goal, plan, skills } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);

    const result = await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ aim: "C1", kind: "setAim" }] },
    });

    const change = result.status === "applied" ? result.change : null;

    await decidePathChange({
      changeId: change?.id ?? "",
      decision: { status: "undone" },
      goalId: goal.id,
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ details: { targetScore: "A2" } });

    await expect(plannedSkills(plan.id)).resolves.not.toContain(skills.fluent);
  });

  it("keeps planning past the aim for an older goal that kept every band", async () => {
    const { goal, plan, skills } = await setup({ level: "A2", targetScore: "B1+" }, OLDER_PLAN);

    await refreshGoalPath({ goalId: goal.id });

    const planned = await plannedSkills(plan.id);

    expect(planned).toContain(skills.work);
    expect(planned).toContain(skills.fluent);
    expect(planned).not.toContain(skills.trip);
    expect(planned).not.toContain(skills.everyday);

    const saved = foundRow(await db.query.plans.findFirst({ where: { id: plan.id } }));
    const graph = saved.graph as { skills: { lessons: number; pastLevel?: true }[] };

    const pastLevel = graph.skills.map((skill) => skill.pastLevel ?? false);

    expect(graph.skills.map((skill) => skill.lessons)).toStrictEqual([4, 4, 4, 4]);
    expect(pastLevel).toStrictEqual([true, true, false, false]);
  });

  it("stops an older plan at its aim once the learner moves the aim", async () => {
    const { goal, plan, skills } = await setup({ level: "none", targetScore: "C1" }, OLDER_PLAN);

    await changeGoalPath({
      goalId: goal.id,
      input: { operations: [{ aim: "B1", kind: "setAim" }] },
    });

    await expect(plannedSkills(plan.id)).resolves.not.toContain(skills.fluent);
  });

  it("refuses an aim for a goal that isn't a language", async () => {
    const { goal } = await setup({ level: "none", targetScore: "A2" }, NEW_PLAN);
    await db.update(tables.goals).set({ kind: "learn" }).where(eq(tables.goals.id, goal.id));

    await expect(
      changeGoalPath({ goalId: goal.id, input: { operations: [{ aim: "B1", kind: "setAim" }] } }),
    ).resolves.toStrictEqual({ error: "notLanguage", status: "invalid" });
  });
});
