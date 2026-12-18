import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../../_test-utils/mock-session";
import { createPathGoals } from "../../goals/create-goals";
import { getReferenceSyllabusNeed } from "../../library/curriculum/goal-curriculum-inputs";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
import { getPathOnboarding } from "./get-onboarding";

async function createGoal({ questionsLater }: { questionsLater?: true } = {}) {
  const result = await createPathGoals({
    goals: [
      {
        details: { onboardingId: randomUUID(), subject: "Byzantine history" },
        kind: "learn",
        language: "en",
        prompt: "byzantine history",
        title: "Byzantine history",
      },
    ],
    questionsLater,
    timeZone: "UTC",
  });

  if (result.status !== "created" || !result.goals[0]) {
    throw new Error(result.status);
  }

  return result.goals[0];
}

async function readOnboarding(goalId: string) {
  const result = await getPathOnboarding({ goalId });

  if (result.status !== "ready") {
    throw new Error(result.status);
  }

  return result.onboarding;
}

describe("the onboarding guide", () => {
  it("guides a first goal from the buddy through its questions, and a later goal without it", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const goal = await createGoal();
    const first = await readOnboarding(goal.id);

    expect(first.steps.slice(0, 3)).toStrictEqual(["buddy", "level", "purpose"]);

    expect(first.guide).toMatchObject({
      firstGoal: true,
      goalAnswers: [],
      questionsLater: false,
      steps: [
        { key: "goal", state: "done" },
        { key: "personalize", state: "current" },
        { key: "lesson", state: "todo" },
        { key: "plan", state: "todo" },
      ],
    });

    expect(first.guide.planQuestions).toBeGreaterThan(1);
    expect(first.guide.aboutYouQuestions).toBeGreaterThan(1);

    const second = await createGoal();
    const later = await readOnboarding(second.id);

    expect(later.guide.firstGoal).toBe(false);
    expect(later.steps).not.toContain("buddy");
  });

  it("goes to lesson 1 first, from creation or the overview, until a question is answered", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const created = await createGoal({ questionsLater: true });
    const later = await readOnboarding(created.id);

    expect(later.steps).toStrictEqual(["plan"]);

    expect(later.guide).toMatchObject({
      questionsLater: true,
      steps: [
        { key: "goal", state: "done" },
        { key: "personalize", state: "later" },
        { key: "lesson", state: "current" },
        { key: "plan", state: "todo" },
      ],
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: created.id } });

    expect(getReferenceSyllabusNeed(saved)).not.toBe("awaitingPurpose");

    const tailored = await getPathOnboarding({ goalId: created.id, tailor: true });

    expect(tailored.status === "ready" && tailored.onboarding.steps).toContain("level");

    await answerPathOnboardingQuestion({
      goalId: created.id,
      input: { level: "basic", question: "level" },
    });

    await expect(
      prisma.goal.findUniqueOrThrow({ where: { id: created.id } }),
    ).resolves.toMatchObject({ questionsLaterAt: null });

    const overview = await goalFixture({
      details: { onboardingId: randomUUID() },
      planRevealedAt: null,
      userId: user.id,
    });

    await answerPathOnboardingQuestion({
      goalId: overview.id,
      input: { question: "questionsLater" },
    });

    await expect(readOnboarding(overview.id)).resolves.toMatchObject({
      guide: { questionsLater: true },
    });
  });

  it("keeps an exam's required country ahead, with no skip, then names it on the goal", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const exam = await goalFixture({
      details: { answered: [], countryDependent: true, onboardingId: randomUUID() },
      kind: "exam",
      planRevealedAt: null,
      questionsLaterAt: new Date(),
      userId: user.id,
    });

    await expect(readOnboarding(exam.id)).resolves.toMatchObject({
      guide: {
        steps: [
          { key: "goal", state: "current" },
          { key: "personalize", state: "todo" },
          { key: "lesson", state: "todo" },
          { key: "plan", state: "todo" },
        ],
      },
      required: ["contentCountry"],
      steps: ["contentCountry", "plan"],
    });

    await answerPathOnboardingQuestion({
      goalId: exam.id,
      input: { country: "CA", question: "contentCountry" },
    });

    await expect(readOnboarding(exam.id)).resolves.toMatchObject({
      guide: { goalAnswers: ["Canada"] },
      required: [],
    });
  });
});
