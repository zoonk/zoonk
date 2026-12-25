import { randomUUID } from "node:crypto";
import { extractMemoryFacts } from "@zoonk/ai/tasks/memory/memory-extraction";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { reconcileMemoryFact } from "@zoonk/ai/tasks/memory/memory-reconcile";
import { db, foundRow, tables } from "@zoonk/db";
import { builtPlanFixture } from "@zoonk/testing/fixtures/built-plan";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { describe, expect, it, vi } from "vitest";
import { confirmCardGoals } from "../../_test-utils/card-goals";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { type GoalDraft } from "../../goals/goal-contract";
import { markPlanRevealed } from "../../goals/mark-plan-revealed";
import { examTestGoalFixture } from "../../learner/_test-utils/exam-test-goal";
import { getCurrentUserMemory } from "../../memory/get-current-user-memory";
import { proposeOnboardingMemory, rememberMemoryCandidate } from "../../memory/memory-follow-ups";
import { PROFILE_QUESTIONS } from "../../profile/questions/profile-question-rules";
import { answerPathOnboardingQuestion } from "./answer-onboarding-question";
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
    await db
      .insert(tables.subscriptions)
      .values({ plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" });
  }

  mockSession(user.id);
  return user;
}

async function createGoal(goals: GoalDraft[] = [draft()]) {
  const result = await confirmCardGoals({ goals });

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
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ placementPreparedAt: null });
  });

  it("owes new placement items when the exam level changes after preparation", async () => {
    const user = await useLearner();
    const goal = await goalFixture({ kind: "exam", planRevealedAt: null, userId: user.id });

    const skill = await skillFixture();

    await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills([skill]) },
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
      db.query.plans.findFirst({ where: { goalId: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ placementPreparedAt: null });

    const owed = foundRow(await db.query.followUps.findFirst({ where: { userId: user.id } }));

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { knownSubjects: ["Math"], level: "basic", question: "level" },
    });

    await expect(
      db.query.followUps.findFirst({ where: { id: owed.id } }).then(foundRow),
    ).resolves.toMatchObject({ revision: owed.revision });
  });

  it("owes learning who the learner is once the plan is revealed", async () => {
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

    await builtPlanFixture({ goalId });
    await markPlanRevealed(goalId);

    await expect(listOwed(user.id)).resolves.toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({ input: { goalId }, key: goalId, kind: "rememberOnboarding" }),
      ]),
    );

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
      db.query.memoryFacts.findMany({ columns: { statement: true }, where: { userId: user.id } }),
    ).resolves.toStrictEqual([{ statement: "Works as a data analyst" }]);
  });

  it("links the material attached to the goal, so research and the curriculum read it", async () => {
    const [user, other] = await Promise.all([useLearner(), userFixture()]);
    const [notes, theirs] = await Promise.all([sourceFixture(), sourceFixture()]);

    await Promise.all([
      learnerSourceFixture({ sourceId: notes.id, userId: user.id }),
      learnerSourceFixture({ sourceId: theirs.id, userId: other.id }),
    ]);

    const result = await confirmCardGoals({ goals: [draft()], sourceIds: [notes.id, theirs.id] });

    const [goal] = result.status === "created" ? result.goals : [];

    await expect(
      db.query.goalSources.findMany({
        columns: { sourceId: true },
        where: { goalId: foundRow(goal).id },
      }),
    ).resolves.toStrictEqual([{ sourceId: notes.id }]);
  });

  it("lists only what's still missing, then the profile and the plan while placement is cold", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const result = await getPathOnboarding({ goalId: goal?.id ?? "" });

    expect(result).toMatchObject({
      onboarding: {
        generationId: null,
        goal: { id: goal?.id },
        goalIds: [goal?.id],
        steps: ["buddy", "level", ...ENGLISH_PROFILE_STEPS, "plan"],
      },
      status: "ready",
    });
  });

  it("offers the course test while its questions are still being written", async () => {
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
      onboarding: {
        placement: {
          mode: "offer",
          test: { kind: "course", offer: { estimatedMinutes: 2, questions: 4 } },
        },
      },
    });

    await expect(getSteps(goal.id)).resolves.toContain("placement");
    await expect(listOwed(user.id)).resolves.toStrictEqual([]);

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { level: null, question: "level", requestPlacement: true },
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: { mode: "direct", test: { kind: "course" } } },
    });
  });

  it("offers the longest course test while the plan is still being built", async () => {
    const user = await useLearner();

    const goal = await goalFixture({
      details: { answered: GOAL_QUESTIONS, level: "basic" },
      kind: "learn",
      planRevealedAt: null,
      userId: user.id,
    });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: {
        placement: {
          mode: "offer",
          test: { kind: "course", offer: { estimatedMinutes: 4, questions: 8 } },
        },
      },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("offers no course test when the course is too short for one or its plan failed", async () => {
    const user = await useLearner();

    const short = await goalFixture({
      details: { answered: GOAL_QUESTIONS, level: "basic" },
      kind: "learn",
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({
      goalId: short.id,
      graph: { skills: plannedSkills([await skillFixture()]) },
    });

    const failed = await goalFixture({
      details: { answered: GOAL_QUESTIONS, level: "basic" },
      kind: "learn",
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({ buildFailedAt: new Date(), goalId: failed.id, graph: { skills: [] } });

    await expect(getSteps(short.id)).resolves.not.toContain("placement");
    await expect(getSteps(failed.id)).resolves.not.toContain("placement");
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
        placement: { mode: "offer", test: { kind: "focus", offer: { minutes: 3, questions: 6 } } },
      },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("offers the level test before its language's questions exist, without starting their writer", async () => {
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
      onboarding: {
        guide: { testMinutes: 6 },
        placement: { mode: "offer", test: { kind: "language" } },
      },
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

    await db
      .insert(tables.languageLevelTests)
      .values({
        content: { questions },
        language,
        model: "test",
        promptVersion: "test",
        runId: "test",
        targetLanguage,
      });

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: { mode: "offer", test: { kind: "language" } } },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("lists an exam's knowledge subjects from its stored notice, not its written tests", async () => {
    const user = await useLearner();
    const citation = { passage: "notice", sourceId: randomUUID() };

    const blueprint = foundRow(
      await db
        .insert(tables.examBlueprints)
        .values({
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
        })
        .returning(),
    );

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

  it("keeps the level when setup resumes", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({ goalId, input: { level: "basic", question: "level" } });

    await expect(getSteps(goalId)).resolves.toStrictEqual([
      "buddy",
      ...ENGLISH_PROFILE_STEPS,
      "placement",
      "plan",
    ]);

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));

    expect(saved.details).toMatchObject({ answered: ["level"], level: "basic" });
  });

  it("saves the buddy on the profile and asks it only once", async () => {
    const user = await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerPathOnboardingQuestion({
      goalId,
      input: { buddy: { kind: "otto", name: "Octavia" }, question: "buddy" },
    });

    const profile = foundRow(
      await db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }),
    );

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

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));

    expect(saved.details).toMatchObject({ knownSubjects: ["Língua Portuguesa"] });
    expect(saved.details).not.toHaveProperty("level");
  });

  it("saves known subjects picked before the exam's first words under the names the exam now uses", async () => {
    const user = await useLearner();
    const blueprint = await examBlueprintFixture({ language: "en" });

    await db
      .insert(tables.examBlueprintWords)
      .values({
        examBlueprintId: blueprint.id,
        language: "en",
        words: { Математика: "Mathematics" },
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

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ details: { knownSubjects: ["Mathematics"] } });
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

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));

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

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));

    expect(saved.details).not.toHaveProperty("level");
  });

  it("saves a civil service exam's target as its position, which research and the plan read", async () => {
    await useLearner();

    const [goal] = await createGoal([
      draft({ details: { examTarget: "position" }, kind: "exam", title: "Passar na PF" }),
    ]);

    const goalId = goal?.id ?? "";
    await answerPathOnboardingQuestion({ goalId, input: { question: "target", target: "Agente" } });

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: goalId } }));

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
        input: { level: "basic", question: "level" },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(getPathOnboarding({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });
});
