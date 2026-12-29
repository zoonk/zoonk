import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { describe, expect, it } from "vitest";
import { confirmCardGoals } from "../../_test-utils/card-goals";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
import { getPathOnboarding } from "./get-onboarding";

type CardGoal = Partial<Parameters<typeof confirmCardGoals>[0]["goals"][number]>;

async function createGoal({ questionsLater, ...goal }: CardGoal & { questionsLater?: true } = {}) {
  const result = await confirmCardGoals({
    goals: [
      {
        kind: "learn",
        language: "en",
        prompt: "byzantine history",
        title: "Byzantine history",
        ...goal,
        details: { onboardingId: randomUUID(), subject: "Byzantine history", ...goal.details },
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

/** A language goal whose own words said the level and what it's for, so no question is left. */
function createLanguageGoal(level: string) {
  return createGoal({
    details: { level, targetScore: "B2" },
    kind: "language",
    prompt: "german",
    targetLanguage: "de",
    title: "German",
  });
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
    await signInLearner();
    const goal = await createGoal();
    const first = await readOnboarding(goal.id);

    expect(first.steps.slice(0, 2)).toStrictEqual(["buddy", "level"]);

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

    expect(first.guide.planQuestions).toBe(1);
    expect(first.guide.aboutYouQuestions).toBeGreaterThan(1);

    const second = await createGoal();
    const later = await readOnboarding(second.id);

    expect(later.guide.firstGoal).toBe(false);
    expect(later.steps).not.toContain("buddy");
  });

  it("goes to lesson 1 first, from creation or the overview, until a question is answered", async () => {
    const user = await signInLearner();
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

    const tailored = await getPathOnboarding({ goalId: created.id, tailor: true });

    expect(tailored.status === "ready" && tailored.onboarding.steps).toContain("level");

    await answerPathOnboardingQuestion({
      goalId: created.id,
      input: { level: "basic", question: "level" },
    });

    await expect(
      db.query.goals.findFirst({ where: { id: created.id } }).then(foundRow),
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
    const user = await signInLearner();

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

  it("offers someone who already speaks the language its test, and has no step for questions nobody was asked", async () => {
    await signInLearner();
    const speaker = await readOnboarding((await createLanguageGoal("intermediate")).id);

    expect(speaker.guide).toMatchObject({ planQuestions: 0, testMinutes: expect.any(Number) });
    expect(speaker.guide.steps[1]).toStrictEqual({ key: "personalize", state: "current" });

    const goal = await createLanguageGoal("none");
    const newcomer = await readOnboarding(goal.id);

    expect(newcomer.guide.steps).toStrictEqual([
      { key: "goal", state: "done" },
      { key: "lesson", state: "current" },
      { key: "plan", state: "todo" },
    ]);
  });
});
