import { POST as startCourseGoal } from "@/app/v1/courses/[courseId]/goals/route";
import { POST as answerSetup } from "@/app/v1/goals/[goalId]/onboarding/answers/route";
import { type Goal, db, eq, foundRow, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { recordFailureReports } from "@zoonk/utils/_test-utils/failure-reports";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { start } from "workflow/api";
import { mockSession } from "../../../../../packages/core/src/_test-utils/mock-session";
import { getStartMock } from "../_test-utils/start-mock";
import { explainQuestionWorkflow } from "../explain/explain-question-workflow";
import { followUpsWorkflow } from "../follow-ups/follow-ups-workflow";
import { researchWorkflow } from "../research/research-workflow";
import { goalContentWorkflow } from "./goal-content-workflow";
import { prepareGoal } from "./prepare-goal";

vi.mock("@zoonk/core/users/get-session", () => import("@/_test-utils/account-session"));

/** A goal as the request that made it leaves it when it ends right after the write. */
async function owedGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}): Promise<Goal> {
  const { id: userId } = attrs.userId ? { id: attrs.userId } : await userFixture();
  const goal = await goalFixture({ ...attrs, userId });

  await db
    .insert(tables.followUps)
    .values({
      input: { goalId: goal.id, platform: "ios" },
      key: goal.id,
      kind: "prepareGoal",
      userId,
    });

  return goal;
}

function startedWorkflows() {
  return getStartMock().mock.calls.map(([workflow]) => workflow);
}

const COURSE_START = { courseStart: { chapterId: null } };

describe(prepareGoal, () => {
  beforeEach(() => {
    vi.mocked(start).mockImplementation(
      async (workflow) =>
        ({
          runId: Object.is(workflow, researchWorkflow) ? "wrun_research" : "wrun_goal",
        }) as Awaited<ReturnType<typeof start>>,
    );
  });

  it("starts a goal whose request ended, once, and gives its run to the request sent again", async () => {
    const [user, course] = await Promise.all([
      userFixture(),
      courseFixture({ isPublished: true, visibility: "public" }),
    ]);

    const goal = await owedGoal({
      details: COURSE_START,
      primaryCourseId: course.id,
      userId: user.id,
    });

    await followUpsWorkflow({ userId: user.id });

    expect(start).toHaveBeenCalledExactlyOnceWith(
      goalContentWorkflow,
      [{ goalId: goal.id, platform: "ios", researchId: null }],
      { hook: { token: `goal-content:${goal.id}` } },
    );

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ generationRunId: "wrun_goal" });

    await expect(db.$count(tables.followUps, eq(tables.followUps.userId, user.id))).resolves.toBe(
      0,
    );

    await expect(prepareGoal({ goalId: goal.id, platform: null })).resolves.toMatchObject({
      generationId: "wrun_goal",
    });

    expect(start).toHaveBeenCalledOnce();
  });

  it("starts the course goal a lost request left behind when the learner starts it again", async () => {
    const [user, course] = await Promise.all([
      userFixture(),
      courseFixture({ isPublished: true, visibility: "public" }),
    ]);

    const goal = await owedGoal({
      details: COURSE_START,
      primaryCourseId: course.id,
      userId: user.id,
    });

    mockSession(user.id);

    const response = await startCourseGoal(
      new NextRequest(`http://localhost/v1/courses/${course.id}/goals`, {
        body: "{}",
        method: "POST",
      }),
      { params: Promise.resolve({ courseId: course.id }) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ goal: { id: goal.id } });
    expect(startedWorkflows()).toStrictEqual([goalContentWorkflow]);
  });

  it("starts a goal left behind when the learner answers its setup", async () => {
    const goal = await owedGoal({ details: { answered: [] } });
    mockSession(goal.userId);

    const response = await answerSetup(
      new NextRequest(`http://localhost/v1/goals/${goal.id}/onboarding/answers`, {
        body: JSON.stringify({ level: "basic", question: "level" }),
        method: "POST",
      }),
      { params: Promise.resolve({ goalId: goal.id }) },
    );

    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ generationId: "wrun_goal" });
  });

  it("keeps a goal owed when its start fails, and starts it on the next pass", async () => {
    const goal = await owedGoal();
    const error = new Error("Connection lost");
    const reports = recordFailureReports();
    vi.mocked(start).mockRejectedValueOnce(error);

    await followUpsWorkflow({ userId: goal.userId });

    expect(reports).toStrictEqual([expect.objectContaining({ error, key: "prepareGoal" })]);

    await expect(
      db.$count(tables.followUps, eq(tables.followUps.userId, goal.userId)),
    ).resolves.toBe(1);

    await followUpsWorkflow({ userId: goal.userId });

    expect(start).toHaveBeenLastCalledWith(
      goalContentWorkflow,
      [{ goalId: goal.id, platform: "ios", researchId: "wrun_research" }],
      { hook: { token: `goal-content:${goal.id}` } },
    );
  });

  it("leaves a goal the learner archived first alone", async () => {
    const goal = await owedGoal({ status: "archived" });

    await followUpsWorkflow({ userId: goal.userId });

    expect(start).not.toHaveBeenCalled();

    await expect(
      db.$count(tables.followUps, eq(tables.followUps.userId, goal.userId)),
    ).resolves.toBe(0);
  });

  it("pays for research only when nothing stored already answers it", async () => {
    const [course, exam, finished] = await Promise.all([
      courseFixture(),
      examBlueprintFixture(),
      userFixture().then((user) => goalFixture({ userId: user.id })),
    ]);

    const fromCourse = { details: COURSE_START, primaryCourseId: course.id };
    const researched = [researchWorkflow, goalContentWorkflow];
    const stored = [goalContentWorkflow];

    const cases = [
      { attrs: {}, starts: researched },
      { attrs: { kind: "exam" }, starts: researched },
      { attrs: { kind: "language" }, starts: stored },
      { attrs: { kind: "explain" }, starts: [explainQuestionWorkflow] },
      { attrs: fromCourse, starts: stored },
      { attrs: { ...fromCourse, kind: "exam" }, starts: researched },
      { attrs: { ...fromCourse, examBlueprintId: exam.id, kind: "exam" }, starts: stored },
      {
        attrs: { ...fromCourse, replacesGoalId: finished.id, userId: finished.userId },
        starts: researched,
      },
      { attrs: { sourcePlanId: crypto.randomUUID() }, starts: stored },
    ] as const;

    for (const { attrs, starts } of cases) {
      getStartMock().mockClear();
      // oxlint-disable-next-line no-await-in-loop -- Each case reads the starts its own goal made.
      const goal = await owedGoal(attrs);
      // oxlint-disable-next-line no-await-in-loop -- Each case reads the starts its own goal made.
      await prepareGoal({ goalId: goal.id, platform: null });

      expect(startedWorkflows()).toStrictEqual(starts);
    }
  });
});
