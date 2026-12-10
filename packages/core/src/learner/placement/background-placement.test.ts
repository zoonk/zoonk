import { randomUUID } from "node:crypto";
import { judgeBackgroundPlacement } from "@zoonk/ai/tasks/profile/background-placement";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { getDailySpendBudgetMicros } from "../../entitlements/limits";
import { type GoalDraft } from "../../goals/goal-contract";
import { getProfileQuestions } from "../../profile/questions/get-profile-questions";
import { answerPathOnboardingQuestion } from "../../view-models/onboarding/answer-onboarding-question";
import { createPathOnboardingGoals } from "../../view-models/onboarding/create-onboarding-goals";
import { getPathOnboarding } from "../../view-models/onboarding/get-onboarding";
import { getPathOnboardingSteps } from "../../view-models/onboarding/onboarding-steps";
import { isPlacementSkipped } from "./placement-contract";

const NARROW_QUESTION = "Which lab results matter for kidney failure in someone with diabetes";

function mockVerdict(covers: boolean) {
  vi.mocked(judgeBackgroundPlacement).mockResolvedValue({
    data: { covers },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "test",
      requestedModel: "openai/gpt-6-luna",
      runId: randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  });
}

function draft(details: GoalDraft["details"] = {}, kind: "exam" | "learn" = "exam"): GoalDraft {
  return {
    details: { onboardingId: randomUUID(), subject: NARROW_QUESTION, ...details },
    kind,
    language: "en",
    prompt: NARROW_QUESTION,
    title: NARROW_QUESTION,
  };
}

async function startGoal(details: GoalDraft["details"] = {}, kind: "exam" | "learn" = "exam") {
  const user = await userFixture();
  mockSession(user.id);

  const result = await createPathOnboardingGoals({ goals: [draft(details, kind)] });

  if (result.status !== "created" || !result.goals[0]) {
    throw new Error(`Goal wasn't created: ${result.status}`);
  }

  return { goalId: result.goals[0].id, user };
}

async function answer(
  goalId: string,
  input: Parameters<typeof answerPathOnboardingQuestion>[0]["input"],
) {
  await expect(answerPathOnboardingQuestion({ goalId, input })).resolves.toMatchObject({
    status: "saved",
  });
}

async function answerAsNurseUpToTheLastScreen(goalId: string, kind: "exam" | "learn" = "exam") {
  await answer(goalId, { purpose: "deep", question: "purpose" });
  await answer(goalId, { level: "none", question: "level" });

  if (kind === "exam") {
    await answer(goalId, { question: "targetDate", targetDate: null });
  }

  await answer(goalId, {
    answer: { declined: false, job: "ICU nurse", status: "work" },
    question: "work",
  });
}

async function answerAsNurse(goalId: string, kind: "exam" | "learn" = "exam") {
  await answerAsNurseUpToTheLastScreen(goalId, kind);

  await answer(goalId, {
    answer: { declined: false, studies: [{ field: "health", subject: "Nursing" }] },
    question: "studies",
  });

  await answer(goalId, { forever: false, question: "skipProfile" });
}

async function plannedSteps(goalId: string) {
  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

  return getPathOnboardingSteps({
    goal: {
      details: goal.details as Record<string, unknown>,
      kind: goal.kind,
      planRevealed: false,
      replacesGoalId: null,
      targetDate: null,
    },
    profile: { hasBuddy: true, hasEarlierGoals: true },
  });
}

describe("a background in the goal's field", () => {
  it("finishes About you without running optional placement when the AI budget runs out", async () => {
    mockVerdict(true);
    const { goalId, user } = await startGoal();
    await answerAsNurseUpToTheLastScreen(goalId);

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("free"),
      count: 1,
      kind: "upload",
      userId: user.id,
    });

    await answer(goalId, { forever: false, question: "skipProfile" });

    expect(judgeBackgroundPlacement).not.toHaveBeenCalled();
    await expect(plannedSteps(goalId)).resolves.not.toContain("placement");
  });

  it("offers placement to a learner who knows nothing of the question yet but works in its field", async () => {
    mockVerdict(true);
    const { goalId, user } = await startGoal();

    await answerAsNurse(goalId);

    expect(judgeBackgroundPlacement).toHaveBeenCalledOnce();

    expect(judgeBackgroundPlacement).toHaveBeenCalledWith(
      expect.objectContaining({
        analytics: expect.objectContaining({ contentScope: "personal", distinctId: user.id }),
        goal: NARROW_QUESTION,
        goalKind: "exam",
        job: "ICU nurse",
        studies: ["Health: Nursing"],
        workStatus: "work",
      }),
    );

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(isPlacementSkipped(goal)).toBe(false);
    await expect(plannedSteps(goalId)).resolves.toContain("placement");

    await answer(goalId, { buddy: { kind: "otto", name: null }, question: "buddy" });

    expect(judgeBackgroundPlacement).toHaveBeenCalledOnce();
  });

  it("keeps a learn goal at the chosen level without an inline background check", async () => {
    const { goalId } = await startGoal({}, "learn");
    await answerAsNurse(goalId, "learn");

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(judgeBackgroundPlacement).not.toHaveBeenCalled();
    expect(isPlacementSkipped(goal)).toBe(true);
  });

  it("keeps a true beginner on the beginner's path with no test and no model call", async () => {
    mockVerdict(true);
    const { goalId } = await startGoal();

    await answer(goalId, { purpose: "deep", question: "purpose" });
    await answer(goalId, { level: "none", question: "level" });

    await answer(goalId, {
      answer: { declined: false, job: null, status: "student" },
      question: "work",
    });

    await answer(goalId, {
      answer: { declined: false, studies: [{ field: "school", subject: null }] },
      question: "studies",
    });

    await answer(goalId, { forever: false, question: "skipProfile" });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(judgeBackgroundPlacement).not.toHaveBeenCalled();
    expect(isPlacementSkipped(goal)).toBe(true);
    await expect(plannedSteps(goalId)).resolves.not.toContain("placement");
  });

  it("pays for one check when the last About you answer arrives twice at once", async () => {
    mockVerdict(true);
    const { goalId } = await startGoal();
    await answerAsNurseUpToTheLastScreen(goalId);

    await Promise.all([
      answerPathOnboardingQuestion({ goalId, input: { forever: false, question: "skipProfile" } }),
      answerPathOnboardingQuestion({ goalId, input: { forever: false, question: "skipProfile" } }),
    ]);

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(judgeBackgroundPlacement).toHaveBeenCalledOnce();
    expect(isPlacementSkipped(goal)).toBe(false);
  });

  it("doesn't pay again for a background whose check failed, and keeps the beginner's path", async () => {
    vi.mocked(judgeBackgroundPlacement).mockRejectedValueOnce(new Error("model unavailable"));
    const { goalId } = await startGoal();

    await answerAsNurse(goalId);
    await answer(goalId, { buddy: { kind: "otto", name: null }, question: "buddy" });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(judgeBackgroundPlacement).toHaveBeenCalledOnce();
    expect(isPlacementSkipped(goal)).toBe(true);
  });

  it('writes the placement questions that "nothing yet" had skipped once the background covers the goal', async () => {
    mockVerdict(true);
    const user = await userFixture();
    mockSession(user.id);

    const goal = await goalFixture({
      details: { answered: ["level"], level: "none" },
      kind: "exam",
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Foundations" }],
        skills: plannedSkills([await skillFixture()]),
      },
      placementPreparedAt: new Date(),
    });

    await answer(goal.id, {
      answer: { declined: false, studies: [{ field: "health", subject: "Nursing" }] },
      question: "studies",
    });

    await answer(goal.id, { forever: false, question: "skipProfile" });

    await expect(listOwed(user.id)).resolves.toContainEqual({
      input: { goalId: goal.id, waitsForNotice: true },
      key: goal.id,
      kind: "preparePlacementItems",
    });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ placementPreparedAt: null });
  });

  it("reads a subject a learner in school names as background", async () => {
    mockVerdict(true);
    const { goalId } = await startGoal();

    await answer(goalId, { purpose: "deep", question: "purpose" });
    await answer(goalId, { level: "none", question: "level" });

    await answer(goalId, {
      answer: { declined: false, studies: [{ field: "school", subject: "AP Biology" }] },
      question: "studies",
    });

    await answer(goalId, { forever: false, question: "skipProfile" });

    expect(judgeBackgroundPlacement).toHaveBeenCalledWith(
      expect.objectContaining({ job: null, studies: ["Middle or high school: AP Biology"] }),
    );
  });

  it("asks once when the background doesn't cover the goal, and offers no test", async () => {
    mockVerdict(false);
    const { goalId } = await startGoal();

    await answerAsNurse(goalId);
    await answer(goalId, { buddy: { kind: "otto", name: null }, question: "buddy" });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(judgeBackgroundPlacement).toHaveBeenCalledOnce();
    expect(isPlacementSkipped(goal)).toBe(true);
  });

  it("checks a returning learner's known background on a new goal once About you is behind them", async () => {
    mockVerdict(true);
    const { goalId, user } = await startGoal();
    await answerAsNurse(goalId);
    vi.mocked(judgeBackgroundPlacement).mockClear();

    const next = await createPathOnboardingGoals({
      goals: [draft({ answered: ["purpose", "level"], level: "none", purpose: "deep" })],
    });

    const nextId = next.status === "created" ? (next.goals[0]?.id ?? "") : "";

    expect(judgeBackgroundPlacement).not.toHaveBeenCalled();

    await answer(nextId, { forever: false, question: "skipProfile" });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: nextId } });

    expect(goal.userId).toBe(user.id);
    expect(judgeBackgroundPlacement).toHaveBeenCalledOnce();
    expect(isPlacementSkipped(goal)).toBe(false);
  });

  it("ignores a verdict a client sends with the goal", async () => {
    const { goalId } = await startGoal({
      backgroundPlacement: { covers: true, source: "forged" },
      level: "none",
    });

    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(goal.details).not.toHaveProperty("backgroundPlacement");
    expect(isPlacementSkipped(goal)).toBe(true);
  });
});

describe("the work answer a goal already gave", () => {
  it("saves a school test's learner as a student, so About you doesn't ask what they do", async () => {
    const { goalId, user } = await startGoal({ classTest: true });

    const work = await prisma.profileAnswer.findUnique({
      where: { userId_question: { question: "work", userId: user.id } },
    });

    expect(work?.outcome).toBe("answered");

    const fact = await prisma.memoryFact.findFirstOrThrow({
      where: { sourceRef: { equals: "work", path: ["id"] }, status: "active", userId: user.id },
    });

    expect(fact).toMatchObject({ origin: "noticed", statement: "Is a student" });

    const setup = await getPathOnboarding({ goalId });

    expect(setup.status === "ready" && setup.onboarding.steps).not.toContain("work");

    const settings = await getProfileQuestions({ locale: "en" });

    expect(settings?.questions.find(({ id }) => id === "work")).toMatchObject({
      saved: { picks: ["student"] },
      status: "answered",
    });
  });

  it("saves a work goal's current role as the learner's job", async () => {
    const { goalId, user } = await startGoal();

    await answer(goalId, { purpose: "work", question: "purpose" });
    await answer(goalId, { question: "role", role: "  ICU nurse ", tasks: "read lab trends" });

    const fact = await prisma.memoryFact.findFirstOrThrow({
      where: { sourceRef: { equals: "work", path: ["id"] }, status: "active", userId: user.id },
    });

    expect(fact).toMatchObject({
      origin: "noticed",
      profileAnswer: { job: "ICU nurse", status: "work" },
    });
  });

  it("combines goals typed together: a school test and a job make one who works and studies", async () => {
    const user = await userFixture();
    mockSession(user.id);

    await createPathOnboardingGoals({
      goals: [draft({ classTest: true }), draft({ purpose: "work", role: "Cashier" })],
    });

    await expect(
      prisma.memoryFact.findFirst({
        where: { sourceRef: { equals: "work", path: ["id"] }, status: "active", userId: user.id },
      }),
    ).resolves.toMatchObject({ profileAnswer: { job: "Cashier", status: "workAndStudy" } });
  });

  it("leaves a career change's current role to the learner, since it may be what they study", async () => {
    const { goalId, user } = await startGoal();

    await answer(goalId, { purpose: "careerChange", question: "purpose" });
    await answer(goalId, { question: "role", role: "student", targetPosition: "Nurse" });

    await expect(prisma.profileAnswer.count({ where: { userId: user.id } })).resolves.toBe(0);
  });

  it("never replaces the learner's own answer, or saves one with Memory off", async () => {
    const own = await startGoal();

    await answer(own.goalId, {
      answer: { declined: false, job: null, status: "neither" },
      question: "work",
    });

    await answer(own.goalId, { purpose: "work", question: "purpose" });
    await answer(own.goalId, { question: "role", role: "Pharmacist" });

    await expect(
      prisma.memoryFact.findFirst({
        where: {
          sourceRef: { equals: "work", path: ["id"] },
          status: "active",
          userId: own.user.id,
        },
      }),
    ).resolves.toMatchObject({ origin: "said", profileAnswer: { status: "neither" } });

    const user = await userFixture();
    await learningProfileFixture({ memoryEnabled: false, userId: user.id });
    mockSession(user.id);

    await createPathOnboardingGoals({ goals: [draft({ classTest: true })] });

    await expect(prisma.profileAnswer.count({ where: { userId: user.id } })).resolves.toBe(0);
  });
});
