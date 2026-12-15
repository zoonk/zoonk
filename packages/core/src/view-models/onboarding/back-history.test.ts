import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
import { getPathOnboarding } from "./get-onboarding";
import { type PathOnboardingAnswerInput } from "./path-onboarding-contract";

const cases: {
  details: Record<string, unknown>;
  input: PathOnboardingAnswerInput;
  name: string;
}[] = [
  {
    details: {
      answered: ["contentCountry", "purpose"],
      contentCountrySource: "picked",
      countryDependent: false,
      purpose: "overview",
    },
    input: { country: "BR", question: "contentCountry" },
    name: "the home country a general topic's card carried",
  },
  {
    details: { answered: ["targetDate", "purpose"], purpose: "overview" },
    input: { question: "targetDate", targetDate: null },
    name: "a date from when learn goals asked one",
  },
];

describe("onboarding's Back history", () => {
  it.each(cases)("leaves out $name, an answer the goal refuses", async ({ details, input }) => {
    const user = await userFixture();
    mockSession(user.id);

    const goal = await goalFixture({
      contentCountry: "BR",
      details,
      kind: "learn",
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });

    const read = await getPathOnboarding({ goalId: goal.id });

    expect(read).toMatchObject({
      onboarding: { goal: { details: { answered: ["purpose"] } } },
      status: "ready",
    });

    await expect(answerPathOnboardingQuestion({ goalId: goal.id, input })).resolves.toStrictEqual({
      status: "invalid",
    });
  });
});
