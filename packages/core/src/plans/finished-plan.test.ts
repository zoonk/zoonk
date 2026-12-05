import { type PlanItemKind, prisma } from "@zoonk/db";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { getGoalPreparation } from "../preparation/get-goal-preparation";
import { getFieldMapView } from "../view-models/map/get-field-map-view";
import { getPlanTabView } from "../view-models/plan/get-plan-view";
import { getSyllabusView } from "../view-models/syllabus/get-syllabus-view";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { createGoalPlan } from "./create-goal-plan";

/** A Monday in 2020, before the learning events other tests write. */
const START = new Date("2020-09-28T12:00:00Z");

const DATE = new Date("2020-10-06T00:00:00Z");

const SIZES = [8, 8, 8, 4];

async function readPlan() {
  const result = await getPlanTabView();
  return result.status === "ready" ? result.view.plan : null;
}

async function readLessons() {
  const result = await getSyllabusView();
  return result.status === "ready" ? result.syllabus.lessons : null;
}

async function readTodayStatus(goalId: string) {
  const result = await getGoalPreparation(goalId);
  return result.status === "ready" ? result.preparation.status : null;
}

async function readNext() {
  const result = await getFieldMapView();
  return result.status === "ready" ? result.map.next : null;
}

async function readMapPhaseStates() {
  const result = await getFieldMapView();
  return result.status === "ready" ? result.map.phases.map((phase) => phase.state) : null;
}

async function finish(planId: string, kinds: PlanItemKind[]) {
  await prisma.planItem.updateMany({
    data: { completedAt: new Date(), status: "done" },
    where: { kind: { in: kinds }, planId, status: "todo" },
  });
}

async function shortLearnGoal(targetDate = DATE) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    phases: SIZES.map((_, index) => `Phase ${index + 1}`),
    skills: SIZES.map((lessons, index) => ({ area: `Area ${index + 1}`, lessons, phase: index })),
  });

  const { goal, plan } = await unplannedGoalFixture({
    dailyMinutes: 24,
    details: { placementDeclined: true },
    kind: "learn",
    settings: { startDate: "2020-09-28" },
    targetDate,
    timezone: "UTC",
    userId: user.id,
  });

  await Promise.all([
    createGoalPlan({ goalId: goal.id, graph: library.graph }),
    learningProfileFixture({ activeGoalId: goal.id, userId: user.id }),
  ]);

  mockSession(user.id);

  const lessons = await prisma.planItem.count({ where: { kind: "lesson", planId: plan.id } });
  const challenges = await prisma.planItem.count({ where: { kind: "boss", planId: plan.id } });

  return { challenges, goal, lessons, plan };
}

describe("a finished plan", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(START);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("keeps an exam's reviews and mocks as closing work after its lessons and challenges", async () => {
    const { goal, plan } = await shortLearnGoal(new Date("2020-10-28T00:00:00Z"));
    await prisma.goal.update({ data: { kind: "exam" }, where: { id: goal.id } });
    await finish(plan.id, ["chapter", "lesson", "boss"]);

    const before = await readPlan();
    const todayStatus = await readTodayStatus(goal.id);

    expect(before?.end).toBeNull();
    expect(before?.status?.kind).not.toBe("finished");
    expect(todayStatus?.kind).not.toBe("finished");

    await finish(plan.id, ["review"]);

    await prisma.planItem.create({
      data: {
        kind: "mock",
        phase: 3,
        planId: plan.id,
        position: 1000,
        scheduledFor: DATE,
        status: "todo",
        titleSnapshot: "Exam rehearsal",
      },
    });

    await expect(readPlan()).resolves.toMatchObject({ end: null });

    await finish(plan.id, ["mock"]);

    await expect(readPlan()).resolves.toMatchObject({ status: { kind: "finished" } });
    await expect(readTodayStatus(goal.id)).resolves.toStrictEqual({ kind: "finished" });
  });

  it("finishes a dated learn plan before its date without waiting for practice reviews", async () => {
    const { challenges, goal, plan } = await shortLearnGoal(new Date("2020-10-28T00:00:00Z"));

    const reviews = await prisma.planItem.findMany({
      where: { kind: "review", planId: plan.id, status: "todo" },
    });

    expect(reviews.length).toBeGreaterThan(0);

    await finish(plan.id, ["chapter", "lesson"]);

    await expect(readPlan()).resolves.toMatchObject({
      status: { challenges, kind: "challengesLeft" },
    });

    await expect(readTodayStatus(goal.id)).resolves.toStrictEqual({
      challenges,
      kind: "challengesLeft",
    });

    await expect(readNext()).resolves.toBeNull();

    await prisma.planItem.updateMany({
      data: { scheduledFor: new Date("2020-10-29T00:00:00Z") },
      where: { kind: { in: ["boss", "review"] }, planId: plan.id, status: "todo" },
    });

    vi.setSystemTime(new Date("2020-10-29T12:00:00Z"));

    await expect(readPlan()).resolves.toMatchObject({
      status: { challenges, kind: "challengesLeft" },
    });

    vi.setSystemTime(START);
    await finish(plan.id, ["boss"]);
    const view = await readPlan();

    expect(view).toMatchObject({ end: { kind: "finished" }, status: { kind: "finished" } });
    expect(view?.phases.every((phase) => phase.state === "done")).toBe(true);
    await expect(readTodayStatus(goal.id)).resolves.toStrictEqual({ kind: "finished" });

    await expect(readMapPhaseStates()).resolves.toStrictEqual(
      view?.phases.map((phase) => phase.state),
    );

    await expect(
      prisma.planItem.count({ where: { kind: "review", planId: plan.id, status: "todo" } }),
    ).resolves.toBe(reviews.length);
  });

  it("counts the lessons the plan chose, so finishing them reads 100%", async () => {
    const { goal, lessons, plan } = await shortLearnGoal();

    expect(lessons).toBeLessThan(SIZES.reduce((sum, size) => sum + size, 0));
    await expect(readLessons()).resolves.toStrictEqual({ done: 0, known: 0, total: lessons });

    await finish(plan.id, ["chapter", "lesson", "boss"]);

    await expect(readLessons()).resolves.toStrictEqual({ done: lessons, known: 0, total: lessons });

    const view = await readPlan();

    expect(view?.status).toStrictEqual({ kind: "finished" });

    expect(view?.end).toStrictEqual({
      finishedOn: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/u),
      kind: "finished",
    });

    expect(view?.phases.every((phase) => phase.state === "done")).toBe(true);
    await expect(readTodayStatus(goal.id)).resolves.toStrictEqual({ kind: "finished" });

    await expect(readMapPhaseStates()).resolves.toStrictEqual(
      view?.phases.map((phase) => phase.state),
    );
  });
});
