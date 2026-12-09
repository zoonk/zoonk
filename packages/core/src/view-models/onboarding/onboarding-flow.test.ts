import { randomUUID } from "node:crypto";
import { extractMemoryFacts } from "@zoonk/ai/tasks/memory/memory-extraction";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { reconcileMemoryFact } from "@zoonk/ai/tasks/memory/memory-reconcile";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { normalizeString } from "@zoonk/utils/string";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { type GoalDraft } from "../../goals/goal-contract";
import { examTestGoalFixture } from "../../learner/_test-utils/exam-test-goal";
import { lowGuessTapItems } from "../../learner/_test-utils/placement-tap-items";
import { getCurrentUserMemory } from "../../memory/get-current-user-memory";
import { proposeOnboardingMemory, rememberMemoryCandidate } from "../../memory/memory-follow-ups";
import { PROFILE_QUESTIONS } from "../../profile/questions/profile-question-contract";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
import { createPathOnboardingGoals } from "./create-onboarding-goals";
import { getPathOnboarding } from "./get-onboarding";
import { ONBOARDING_QUESTIONS } from "./onboarding-contract";

/** These goals are in English, whose "you" never marks gender, so the address question stays in Settings. */
const ENGLISH_PROFILE_STEPS = PROFILE_QUESTIONS.filter((question) => question !== "addressForm");

const MEMORY_PROVENANCE = {
  generatedAt: "2026-10-08T12:00:00.000Z",
  model: "openai/gpt-6-luna",
  promptVersion: "memory-test",
  runId: "run-memory-test",
};

function mockWorkFact(statement: string) {
  vi.mocked(extractMemoryFacts).mockResolvedValue({
    data: {
      facts: [
        {
          category: "background",
          evidence: statement,
          expiresOn: null,
          intent: "remember",
          origin: "said",
          statement,
        },
      ],
    },
    provenance: MEMORY_PROVENANCE,
  } as Awaited<ReturnType<typeof extractMemoryFacts>>);

  vi.mocked(gateMemoryFact).mockResolvedValue({ decision: "keep", sensitive: false } as Awaited<
    ReturnType<typeof gateMemoryFact>
  >);

  vi.mocked(reconcileMemoryFact).mockResolvedValue({ decision: { action: "add" } } as Awaited<
    ReturnType<typeof reconcileMemoryFact>
  >);
}

function draft(attrs: Partial<GoalDraft> = {}): GoalDraft {
  return {
    details: { onboardingId: randomUUID(), subject: "Quantum physics" },
    kind: "learn",
    language: "en",
    prompt: "i want to understand quantum physics",
    title: "Understand quantum physics",
    ...attrs,
  };
}

async function useLearner({ plus = false } = {}) {
  const user = await userFixture();

  if (plus) {
    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });
  }

  mockSession(user.id);
  return user;
}

async function createGoal(goals: GoalDraft[] = [draft()]) {
  const result = await createPathOnboardingGoals({ goals });

  if (result.status !== "created") {
    throw new Error(`Goal wasn't created: ${result.status}`);
  }

  return result.goals;
}

async function getSteps(goalId: string) {
  const result = await getPathOnboarding({ goalId });
  return result.status === "ready" ? result.onboarding.steps : [];
}

const GOAL_QUESTIONS = ONBOARDING_QUESTIONS;

describe("onboarding a new goal", () => {
  it("does not owe placement from the first level answer while the graph is still empty", async () => {
    const user = await useLearner();

    const goal = await goalFixture({
      details: { answered: ["purpose"], onboardingId: crypto.randomUUID(), purpose: "overview" },
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { level: "basic", question: "level" },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ placementPreparedAt: null });
  });

  it("owes new placement items when the exam level changes after preparation", async () => {
    const user = await useLearner();
    const goal = await goalFixture({ kind: "exam", planRevealedAt: null, userId: user.id });

    const skill = await skillFixture();

    await planFixture({
      goalId: goal.id,
      graph: { phases: [{ milestone: null, name: "Foundations" }], skills: plannedSkills([skill]) },
      placementPreparedAt: new Date(),
    });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { knownSubjects: ["Math"], level: "basic", question: "level" },
    });

    await expect(listOwed(user.id)).resolves.toContainEqual({
      input: { goalId: goal.id, waitsForNotice: true },
      key: goal.id,
      kind: "preparePlacementItems",
    });

    await expect(
      prisma.plan.findUniqueOrThrow({ where: { goalId: goal.id } }),
    ).resolves.toMatchObject({ placementPreparedAt: null });

    const owed = await prisma.followUp.findFirstOrThrow({ where: { userId: user.id } });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { knownSubjects: ["Math"], level: "basic", question: "level" },
    });

    await expect(
      prisma.followUp.findUniqueOrThrow({ where: { id: owed.id } }),
    ).resolves.toMatchObject({ revision: owed.revision });
  });

  it("owes learning who the learner is and their first lessons once the schedule is answered", async () => {
    const user = await useLearner();
    mockWorkFact("Works as a data analyst");

    const [goal] = await createGoal([
      draft({
        details: { onboardingId: randomUUID(), role: "data analyst", subject: "SQL" },
        prompt: "i want to get better at sql for my job",
        title: "Get better at SQL",
      }),
    ]);

    const goalId = goal?.id ?? "";

    expect(goal?.title).toBe("Get better at SQL");
    await expect(getCurrentUserMemory()).resolves.toMatchObject({ enabled: true });

    await answerPathOnboardingQuestion({ goalId, input: { purpose: "work", question: "purpose" } });

    await expect(listOwed(user.id)).resolves.toMatchObject([
      { key: goalId, kind: "prepareGoalLessons" },
      { input: { goalId }, key: goalId, kind: "rememberOnboarding" },
    ]);

    const proposed = await proposeOnboardingMemory({ goalId, userId: user.id });
    const candidate = proposed?.candidates[0];

    if (!proposed || !candidate) {
      throw new Error("Onboarding proposed no facts");
    }

    await rememberMemoryCandidate({
      candidate,
      context: proposed.context,
      gate: { sensitive: false },
    });

    expect(extractMemoryFacts).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        input: expect.stringContaining("role: data analyst"),
        source: "onboarding",
      }),
    );

    await expect(
      prisma.memoryFact.findMany({ select: { statement: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ statement: "Works as a data analyst" }]);
  });

  it("links the material attached to the goal, so research and the curriculum read it", async () => {
    const [user, other] = await Promise.all([useLearner(), userFixture()]);
    const [notes, theirs] = await Promise.all([sourceFixture(), sourceFixture()]);

    await Promise.all([
      learnerSourceFixture({ sourceId: notes.id, userId: user.id }),
      learnerSourceFixture({ sourceId: theirs.id, userId: other.id }),
    ]);

    const result = await createPathOnboardingGoals({
      goals: [draft()],
      sourceIds: [notes.id, theirs.id],
    });

    const [goal] = result.status === "created" ? result.goals : [];

    await expect(
      prisma.goalSource.findMany({ select: { sourceId: true }, where: { goalId: goal?.id } }),
    ).resolves.toStrictEqual([{ sourceId: notes.id }]);
  });

  it("lists only what's still missing, then the profile, the time and the plan while placement is cold", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const result = await getPathOnboarding({ goalId: goal?.id ?? "" });

    expect(result).toMatchObject({
      onboarding: {
        followUps: [],
        generationId: null,
        goal: { id: goal?.id },
        goalIds: [goal?.id],
        steps: [
          "purpose",
          "level",
          "targetDate",
          ...ENGLISH_PROFILE_STEPS,
          "buddy",
          "schedule",
          "plan",
        ],
        timeChoices: expect.arrayContaining([{ minutes: 60, split: null }]),
      },
      status: "ready",
    });
  });

  it("offers a ready course, and keeps a cold course when the learner asks for the test", async () => {
    const user = await useLearner();

    const goal = await goalFixture({
      details: { answered: GOAL_QUESTIONS, level: "basic" },
      kind: "learn",
      planRevealedAt: null,
      userId: user.id,
    });

    const skills = await Promise.all([skillFixture(), skillFixture()]);

    await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills(skills) },
      items: skills.map((skill) => ({ skillId: skill.id })),
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: null },
    });

    await expect(getSteps(goal.id)).resolves.not.toContain("placement");
    await expect(listOwed(user.id)).resolves.toStrictEqual([]);

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { level: null, question: "level", requestPlacement: true },
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: { mode: "direct", test: { kind: "course" } } },
    });

    await expect(getSteps(goal.id)).resolves.toContain("placement");

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { level: "basic", question: "level" },
    });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: {
        placement: {
          mode: "offer",
          test: { kind: "course", offer: { estimatedMinutes: 2, questions: 4 } },
        },
      },
    });
  });

  it("offers Focus only when the opening subject can serve a question", async () => {
    const { blueprint, goal, skills, user } = await examTestGoalFixture({
      subjects: [
        { items: 0, name: "Math", questions: 10 },
        { items: 0, name: "History", questions: 5 },
      ],
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: null },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);

    await itemFixture({
      content: choiceItemContent(),
      examBlueprintId: blueprint.id,
      skillId: skills[0]!.id,
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: {
        placement: { mode: "offer", test: { kind: "focus", offer: { minutes: 6, questions: 6 } } },
      },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("reads the learner's language bank without starting its writer", async () => {
    const user = await useLearner();
    const language = "pt";
    const targetLanguage = `en-x-${randomUUID().slice(0, 5)}`;

    const goal = await goalFixture({
      details: { answered: GOAL_QUESTIONS, level: "basic" },
      kind: "language",
      language,
      planRevealedAt: null,
      targetLanguage,
      userId: user.id,
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: null },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);

    const questions = CEFR_LEVELS.map((level) => ({
      answerIndex: 0,
      id: `reading-${level}`,
      level,
      options: ["a", "b", "c", "d"],
      passage: "An invitation",
      question: "Where is the party?",
      skill: "reading",
    }));

    await prisma.languageLevelTest.create({
      data: {
        content: { questions },
        language,
        model: "test",
        promptVersion: "test",
        runId: "test",
        targetLanguage,
      },
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: { mode: "offer", test: { kind: "language" } } },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("lists an exam's knowledge subjects from its stored notice, not its written tests", async () => {
    const user = await useLearner();
    const citation = { passage: "notice", sourceId: randomUUID() };

    const blueprint = await prisma.examBlueprint.create({
      data: {
        country: "BR",
        identityKey: `e2e-exam-${randomUUID()}`,
        language: "en",
        model: "test",
        name: "Test exam",
        promptVersion: "test",
        runId: "test",
        structure: {
          formats: [],
          mock: {
            adaptive: false,
            citations: [],
            order: null,
            scoring: { description: "", method: "raw" },
            sections: [
              {
                day: null,
                kind: "objective",
                minutes: null,
                name: "Objective test",
                questions: 90,
              },
              {
                day: null,
                kind: "written",
                minutes: 180,
                name: "Written test (P3)",
                questions: null,
              },
            ],
            timeLimitMinutes: null,
            totalQuestions: null,
          },
          rules: [],
          subjects: [
            ...["Languages", "Mathematics and its Technologies"].map((name) => ({
              citation,
              name,
              questions: 45,
              shortName: name === "Languages" ? null : "Math",
              topics: [],
              weight: null,
            })),
            {
              citation,
              group: "Written test (P3)",
              name: "Discursive answers",
              questions: null,
              topics: ["Two discursive questions"],
              weight: null,
            },
            { citation, name: "Essay", questions: null, topics: [], weight: null },
          ],
        },
      },
    });

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      userId: user.id,
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: {
        examSubjects: [
          { name: "Languages", shortName: null },
          { name: "Mathematics and its Technologies", shortName: "Math" },
        ],
      },
    });
  });

  it("offers a Library course that teaches the goal once every question about it is answered", async () => {
    await useLearner();
    const subject = `Tide pools ${randomUUID().slice(0, 8)}`;
    const organization = await aiOrganizationFixture();

    const course = await courseFixture({
      isPublished: true,
      language: "en",
      normalizedTitle: normalizeString(subject),
      organizationId: organization.id,
      title: subject,
    });

    const [goal] = await createGoal([
      draft({ details: { onboardingId: randomUUID(), subject }, title: `Learn ${subject}` }),
    ]);

    const goalId = goal?.id ?? "";

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { libraryCourse: null },
    });

    await answerPathOnboardingQuestion({
      goalId,
      input: { purpose: "overview", question: "purpose" },
    });

    await answerPathOnboardingQuestion({
      goalId,
      input: { question: "targetDate", targetDate: null },
    });

    await answerPathOnboardingQuestion({ goalId, input: { level: "none", question: "level" } });

    await expect(getPathOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: {
        libraryCourse: {
          brandSlug: organization.slug,
          chapterCount: 0,
          courseId: course.id,
          courseSlug: course.slug,
          title: subject,
        },
      },
    });
  });

  it("never asks a question twice, even when it was skipped", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({ goalId, input: { purpose: "work", question: "purpose" } });
    const afterPurpose = await getSteps(goalId);

    expect(afterPurpose.slice(0, 2)).toStrictEqual(["level", "role"]);

    await answerPathOnboardingQuestion({ goalId, input: { question: "role", role: null } });

    await answerPathOnboardingQuestion({
      goalId,
      input: { question: "targetDate", targetDate: null },
    });

    await answerPathOnboardingQuestion({ goalId, input: { level: "basic", question: "level" } });

    await expect(getSteps(goalId)).resolves.toStrictEqual([
      ...ENGLISH_PROFILE_STEPS,
      "buddy",
      "schedule",
      "plan",
    ]);

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).toMatchObject({
      answered: ["purpose", "role", "targetDate", "level"],
      level: "basic",
      purpose: "work",
    });
  });

  it("saves the role with what it's for at work", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({ goalId, input: { purpose: "work", question: "purpose" } });

    await answerPathOnboardingQuestion({
      goalId,
      input: { question: "role", role: "Marketing analyst", tasks: "A/B tests and reports" },
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).toMatchObject({
      purpose: "work",
      role: "Marketing analyst",
      tasks: "A/B tests and reports",
    });
  });

  it("saves the role a career change aims for, leaving out what was skipped", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({
      goalId,
      input: { purpose: "careerChange", question: "purpose" },
    });

    await answerPathOnboardingQuestion({
      goalId,
      input: { question: "role", role: null, targetPosition: "Data analyst" },
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).toMatchObject({
      purpose: "careerChange",
      targetPosition: "Data analyst",
    });

    expect(saved.details).not.toHaveProperty("role");
    await expect(getSteps(goalId)).resolves.not.toContain("role");
  });

  it("saves the buddy on the profile and asks it only once", async () => {
    const user = await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({
      goalId,
      input: { buddy: { kind: "otto", name: "Octavia" }, question: "buddy" },
    });

    const profile = await prisma.userLearningProfile.findUniqueOrThrow({
      where: { userId: user.id },
    });

    expect(profile).toMatchObject({ buddyKind: "otto", buddyName: "Octavia" });
    await expect(getSteps(goalId)).resolves.not.toContain("buddy");
  });

  it("saves the exam's subjects the learner knows well with their level", async () => {
    await useLearner();
    const [goal] = await createGoal([draft({ kind: "exam", title: "Passar na Câmara" })]);
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({
      goalId,
      input: { knownSubjects: ["Língua Portuguesa"], level: null, question: "level" },
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).toMatchObject({ knownSubjects: ["Língua Portuguesa"] });
    expect(saved.details).not.toHaveProperty("level");
  });

  it("saves known subjects picked before the exam's first words under the names the exam now uses", async () => {
    const user = await useLearner();
    const blueprint = await examBlueprintFixture({ language: "en" });

    await prisma.examBlueprintWords.create({
      data: { examBlueprintId: blueprint.id, language: "en", words: { Математика: "Mathematics" } },
    });

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      language: "en",
      planRevealedAt: null,
      userId: user.id,
    });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { knownSubjects: ["Математика"], level: null, question: "level" },
    });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      details: { knownSubjects: ["Mathematics"] },
    });
  });

  it("replaces the subjects the learner knows when they go back and answer again", async () => {
    await useLearner();
    const [goal] = await createGoal([draft({ kind: "exam", title: "Pass IELTS" })]);
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({
      goalId,
      input: { knownSubjects: ["Listening", "Reading"], level: null, question: "level" },
    });

    await answerPathOnboardingQuestion({
      goalId,
      input: { knownSubjects: [], level: null, question: "level" },
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).not.toHaveProperty("knownSubjects");
  });

  it("replaces the level the learner gave when they go back and ask for the quick test", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({
      goalId,
      input: { level: "intermediate", question: "level" },
    });

    await answerPathOnboardingQuestion({ goalId, input: { level: null, question: "level" } });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).not.toHaveProperty("level");
  });

  it("saves a civil service exam's target as its position, which research and the plan read", async () => {
    await useLearner();

    const [goal] = await createGoal([
      draft({ details: { examTarget: "position" }, kind: "exam", title: "Passar na PF" }),
    ]);

    const goalId = goal?.id ?? "";
    await answerPathOnboardingQuestion({ goalId, input: { question: "target", target: "Agente" } });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).toMatchObject({ targetPosition: "Agente" });
    await expect(getSteps(goalId)).resolves.not.toContain("target");
  });

  it("asks a learner's second goal no mode or buddy", async () => {
    const user = await useLearner({ plus: true });
    await goalFixture({ userId: user.id });

    const [goal] = await createGoal([
      draft({ details: { examTarget: "score" }, kind: "exam", title: "Pass the SAT" }),
    ]);

    await expect(getSteps(goal?.id ?? "")).resolves.toStrictEqual([
      "target",
      "level",
      ...ENGLISH_PROFILE_STEPS,
      "schedule",
      "plan",
    ]);
  });

  it("keeps other learners' goals private", async () => {
    const owner = await userFixture();
    const goal = await goalFixture({ userId: owner.id });
    await useLearner();

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(
      answerPathOnboardingQuestion({
        goalId: goal.id,
        input: { purpose: "deep", question: "purpose" },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });
});
