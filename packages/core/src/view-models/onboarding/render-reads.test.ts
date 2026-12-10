import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
import { getLessonFit } from "./get-lesson-fit";
import { getPathOnboarding } from "./get-onboarding";
import { getOnboardingDraft, getPathOnboardingDraft } from "./get-onboarding-draft";
import { getOnboardingResume } from "./get-onboarding-resume";
import { pathOnboardingDraftViewSchema } from "./onboarding-view-schemas";
import {
  pathOnboardingAnswerInputSchema,
  pathOnboardingViewSchema,
} from "./path-onboarding-contract";
import { revisePathOnboardingDraft } from "./revise-onboarding-draft";

describe("onboarding supporting reads", () => {
  it("reads a saved draft without writing", async () => {
    const user = await userFixture();
    const draft = await onboardingDraftFixture({ userId: user.id });
    mockSession(user.id);
    const counts = await countDatabaseStatements(() => getOnboardingDraft({ draftId: draft.id }));

    expect(counts.writes).toBe(0);
    expect(counts.result.status).toBe("ready");
  });

  it("reads old cards as path drafts and accepts exam dates only on exam goals", async () => {
    const user = await userFixture();

    const common = {
      dailyMinutes: 20,
      details: { answered: ["schedule", "targetDate", "reason"], studyTimeNote: "after dinner" },
      language: "en",
      prompt: "Learn chemistry and study for my physics exam",
      targetDate: "2030-08-15",
    };

    const draft = await onboardingDraftFixture({
      understanding: {
        goals: [
          { draft: { ...common, kind: "learn", title: "Learn chemistry" }, examDates: [] },
          { draft: { ...common, kind: "exam", title: "Physics exam" }, examDates: [] },
        ],
        schedule: {
          dailyMinutes: 20,
          studyDays: [2],
          studyTime: "19:00",
          studyTimeNote: "after dinner",
        },
        status: "goals",
      },
      userId: user.id,
    });

    mockSession(user.id);

    const { result, writes } = await countDatabaseStatements(() =>
      getPathOnboardingDraft({ draftId: draft.id }),
    );

    expect(writes).toBe(0);
    expect(result.status).toBe("ready");

    if (result.status !== "ready" || result.draft.understanding?.status !== "goals") {
      throw new Error("Expected a path draft with two goals");
    }

    expect(pathOnboardingDraftViewSchema.safeParse(result.draft).success).toBe(true);
    expect(result.draft.understanding).not.toHaveProperty("schedule");
    expect(result.draft.understanding.goals[0]?.draft).not.toHaveProperty("dailyMinutes");
    expect(result.draft.understanding.goals[0]?.draft).not.toHaveProperty("targetDate");

    expect(result.draft.understanding.goals[0]?.draft.details).toMatchObject({
      answered: ["reason"],
    });

    expect(result.draft.understanding.goals[0]?.draft.details).not.toHaveProperty("studyTimeNote");
    expect(result.draft.understanding.goals[1]?.draft.targetDate).toBe(common.targetDate);

    await expect(
      revisePathOnboardingDraft({
        draftId: draft.id,
        edit: { field: "targetDate", goal: 0, value: common.targetDate },
      }),
    ).resolves.toStrictEqual({ status: "invalid" });
  });

  it("resumes a saved draft without writing", async () => {
    const user = await userFixture();
    await onboardingDraftFixture({ userId: user.id });
    mockSession(user.id);
    const counts = await countDatabaseStatements(getOnboardingResume);

    expect(counts.writes).toBe(0);
    expect(counts.result).toMatchObject({ resume: { kind: "draft" }, status: "ready" });
  });

  it("accepts an unknown exam date and advances the path setup", async () => {
    const user = await userFixture();

    const goal = await goalFixture({
      details: { answered: ["contentCountry", "level", "reason", "target"], classTest: true },
      kind: "exam",
      planRevealedAt: null,
      targetDate: null,
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });
    mockSession(user.id);

    const before = await getPathOnboarding({ goalId: goal.id });

    expect(before).toMatchObject({
      onboarding: { steps: expect.arrayContaining(["targetDate"]) },
      status: "ready",
    });

    const input = pathOnboardingAnswerInputSchema.parse({ question: "targetDate" });

    await expect(answerPathOnboardingQuestion({ goalId: goal.id, input })).resolves.toMatchObject({
      status: "saved",
    });

    const { result, writes } = await countDatabaseStatements(() =>
      getPathOnboarding({ goalId: goal.id }),
    );

    expect(writes).toBe(0);

    expect(result).toMatchObject({ onboarding: { goal: { examDate: null } }, status: "ready" });

    const onboarding = pathOnboardingViewSchema.parse(
      result.status === "ready" && result.onboarding,
    );

    expect(onboarding.steps).not.toContain("targetDate");
    expect(onboarding.steps).not.toContain("schedule");
  });

  it("reads a lesson's public home chapter and course without writing", async () => {
    const { lessons, course } = await catalogCourseFixture({ lessonCounts: [2, 1] });

    const counts = await countDatabaseStatements(() =>
      getLessonFit({ lessonId: lessons[1]![0]!.id }),
    );

    expect(counts.writes).toBe(0);
    expect(counts.result?.course?.id).toBe(course.id);
  });
});
