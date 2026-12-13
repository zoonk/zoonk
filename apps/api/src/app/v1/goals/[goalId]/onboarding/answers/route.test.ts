import { answerPathOnboardingQuestion } from "@zoonk/core/view-models/onboarding/answer-onboarding-question";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST as answer } from "./route";

vi.mock("@zoonk/core/view-models/onboarding/answer-onboarding-question", () => ({
  answerPathOnboardingQuestion: vi.fn(),
}));

const GOAL_ID = "019c9bd7-bf11-73cb-9cc8-fe371298190b";

describe("POST /v1/goals/{goalId}/onboarding/answers", () => {
  it("rejects a schedule answer before calling core", async () => {
    const response = await answer(
      new NextRequest(`http://localhost/v1/goals/${GOAL_ID}/onboarding/answers`, {
        body: JSON.stringify({ dailyMinutes: 5, question: "schedule" }),
        method: "POST",
      }),
      { params: Promise.resolve({ goalId: GOAL_ID }) },
    );

    expect(response.status).toBe(400);

    await expect(response.json()).resolves.toMatchObject({ error: { code: "VALIDATION_ERROR" } });

    expect(answerPathOnboardingQuestion).not.toHaveBeenCalled();
  });

  it("lets core decide whether the learner can skip the exam date", async () => {
    vi.mocked(answerPathOnboardingQuestion).mockResolvedValueOnce({ status: "notFound" });

    const response = await answer(
      new NextRequest(`http://localhost/v1/goals/${GOAL_ID}/onboarding/answers`, {
        body: JSON.stringify({ question: "targetDate", targetDate: null }),
        method: "POST",
      }),
      { params: Promise.resolve({ goalId: GOAL_ID }) },
    );

    expect(response.status).toBe(404);

    expect(answerPathOnboardingQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        goalId: GOAL_ID,
        input: { question: "targetDate", targetDate: null },
      }),
    );
  });
});
