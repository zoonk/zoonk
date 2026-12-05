import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { startCourseWithPlan } from "../goals/_test-utils/start-course-with-plan";
import { createGoalPlan } from "../plans/create-goal-plan";
import { getGoalPlan } from "../plans/get-goal-plan";
import {
  NUMBERS_DAYS,
  NUMBERS_NOW,
  estimateNumbersFixture,
} from "./_test-utils/estimate-numbers-fixture";
import { loadCourseEstimateData } from "./_utils/course-estimate-data";
import { estimateCoursePlan } from "./course-estimate";

describe("public course plan numbers", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NUMBERS_NOW);
  });

  afterEach(() => vi.useRealTimers());

  it("agrees with the started plan when date, level, pace and study days are the same", async () => {
    const [{ course }, user] = await Promise.all([estimateNumbersFixture(), userFixture()]);
    const input = { dailyMinutes: 30, studyDays: NUMBERS_DAYS, targetDate: "2020-10-23" };
    const estimate = await estimateCoursePlan({ ...input, courseId: course.id });
    mockSession(user.id);

    const started = await startCourseWithPlan({
      courseId: course.id,
      input: { ...input, level: "none", timeZone: "UTC" },
    });

    if (started.status !== "created" || !estimate) {
      throw new Error("Expected course start and estimate");
    }

    const data = await loadCourseEstimateData(course.id, "2020-09-28");

    if (!data) {
      throw new Error("Expected reused published curriculum");
    }

    await createGoalPlan({ goalId: started.goal.id, graph: data.sourceGraph });
    const result = await getGoalPlan(started.goal.id);

    if (result.status !== "ready") {
      throw new Error("Expected actual plan");
    }

    expect(result.plan.numbers).toBeDefined();
    expect(result.plan.numbers).toStrictEqual(estimate.numbers);
  });
});
