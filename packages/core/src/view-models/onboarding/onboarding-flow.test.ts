import { randomUUID } from "node:crypto";
import { extractMemoryFacts } from "@zoonk/ai/tasks/memory/memory-extraction";
import { gateMemoryFact } from "@zoonk/ai/tasks/memory/memory-gate";
import { reconcileMemoryFact } from "@zoonk/ai/tasks/memory/memory-reconcile";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { libraryChapterFixture } from "@zoonk/testing/fixtures/library-chapters";
import {
  chapterLessonFixture,
  lessonSkillFixture,
  libraryLessonFixture,
} from "@zoonk/testing/fixtures/library-lessons";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { choiceItemContent, itemFixture, skillFixture } from "@zoonk/testing/fixtures/skills";
import {
  examBlueprintFixture,
  learnerSourceFixture,
  sourceFixture,
} from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { CEFR_LEVELS } from "@zoonk/utils/cefr";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { normalizeString } from "@zoonk/utils/string";
import { after } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../../_test-utils/follow-ups";
import { mockSession } from "../../_test-utils/mock-session";
import { analytics } from "../../_test-utils/test-boundaries";
import { type GoalDraft } from "../../goals/goal-contract";
import { recordGoalGeneration } from "../../goals/record-goal-generation";
import { examTestGoalFixture } from "../../learner/_test-utils/exam-test-goal";
import { lowGuessTapItems } from "../../learner/_test-utils/placement-tap-items";
import { getCurrentUserMemory } from "../../memory/get-current-user-memory";
import { proposeOnboardingMemory, rememberMemoryCandidate } from "../../memory/memory-follow-ups";
import { findPlanFirstLessonId } from "../../plans/_utils/plan-first-lesson";
import { refreshGoalPlan } from "../../plans/refresh-goal-plan";
import { PROFILE_QUESTIONS } from "../../profile/questions/profile-question-contract";
import * as placementOffer from "./_utils/onboarding-placement";
import { answerOnboardingQuestion } from "./answer-onboarding-question";
import { createOnboardingGoals } from "./create-onboarding-goals";
import { getOnboarding } from "./get-onboarding";
import {
  ONBOARDING_QUESTIONS,
  type OnboardingAnswerInput,
  type OnboardingStep,
} from "./onboarding-contract";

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
  const result = await createOnboardingGoals({ dailyMinutes: 15, goals });

  if (result.status !== "created") {
    throw new Error(`Goal wasn't created: ${result.status}`);
  }

  return result.goals;
}

async function getSteps(goalId: string) {
  const result = await getOnboarding({ goalId });
  return result.status === "ready" ? result.onboarding.steps : [];
}

const GOAL_QUESTIONS = ONBOARDING_QUESTIONS.filter((question) => question !== "schedule");

/** The goal's own questions are answered up front, so the rest are these and the questions about the learner. */
const ANSWERS: Partial<Record<OnboardingStep, OnboardingAnswerInput>> = {
  buddy: { buddy: { kind: "otto", name: "Octavia" }, question: "buddy" },
  placement: { question: "placement" },
  schedule: { dailyMinutes: 120, question: "schedule" },
};

/** Answers each screen in the order onboarding asks, until the plan. */
async function answerUntilPlan(goalId: string): Promise<void> {
  const [step] = await getSteps(goalId);

  if (step === undefined || step === "plan") {
    return;
  }

  await answerOnboardingQuestion({
    goalId,
    input: ANSWERS[step] ?? { forever: false, question: "skipProfile" },
  });

  return answerUntilPlan(goalId);
}

/** Skills of one area and weight, in this order: at 15 minutes a day the exam's month can't hold them all. */
const SKILL_LESSONS = [25, 15, 25, 15];

async function shortExamFixture(userId: string) {
  const [goal, chapter, skills] = await Promise.all([
    goalFixture({
      dailyMinutes: 15,
      details: { answered: GOAL_QUESTIONS, placementDeclined: true },
      kind: "exam",
      planRevealedAt: null,
      targetDate: new Date(Date.now() + 30 * MS_PER_DAY),
      userId,
    }),
    libraryChapterFixture({ title: "Life sciences" }),
    Promise.all(SKILL_LESSONS.map((_, index) => skillFixture({ name: `Skill ${index + 1}` }))),
  ]);

  await planFixture({
    goalId: goal.id,
    graph: {
      phases: [{ milestone: null, name: "Exam" }],
      skills: skills.map((skill, index) => ({
        area: "Life sciences",
        lessons: SKILL_LESSONS[index],
        name: skill.name,
        phase: 0,
        skillId: skill.id,
        weight: 5,
      })),
    },
  });

  await Promise.all(
    skills.flatMap((skill, index) =>
      Array.from({ length: SKILL_LESSONS[index] ?? 0 }, async (_, position) => {
        const lesson = await libraryLessonFixture({
          homeChapterId: chapter.id,
          title: `${skill.name} lesson ${position + 1}`,
        });

        await Promise.all([
          chapterLessonFixture({
            chapterId: chapter.id,
            lessonId: lesson.id,
            position: index * 100 + position,
          }),
          lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id }),
        ]);
      }),
    ),
  );

  await refreshGoalPlan({ goalId: goal.id, mode: "forced" });
  return goal;
}

describe("onboarding a new goal", () => {
  it("opens the plan with the lesson written while the learner answered, though the time a day reorders it", async () => {
    const user = await useLearner();
    const goal = await shortExamFixture(user.id);
    const written = await findPlanFirstLessonId({ goalId: goal.id });

    expect(written).toStrictEqual(expect.any(String));

    await prisma.lesson.update({
      data: { contentStatus: "running" },
      where: { id: written ?? "" },
    });

    await answerUntilPlan(goal.id);

    await expect(findPlanFirstLessonId({ goalId: goal.id })).resolves.toBe(written);
  });

  it("does not owe placement from the first level answer while the graph is still empty", async () => {
    const user = await useLearner();

    const goal = await goalFixture({
      details: { answered: ["purpose"], onboardingId: crypto.randomUUID(), purpose: "overview" },
      planRevealedAt: null,
      userId: user.id,
    });

    await planFixture({ goalId: goal.id });

    await answerOnboardingQuestion({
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

    await answerOnboardingQuestion({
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

    await answerOnboardingQuestion({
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

    await answerOnboardingQuestion({ goalId, input: { dailyMinutes: 15, question: "schedule" } });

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

    const result = await createOnboardingGoals({
      dailyMinutes: 15,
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
    const result = await getOnboarding({ goalId: goal?.id ?? "" });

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

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: null },
    });

    await expect(getSteps(goal.id)).resolves.not.toContain("placement");
    await expect(listOwed(user.id)).resolves.toStrictEqual([]);

    await answerOnboardingQuestion({
      goalId: goal.id,
      input: { level: null, question: "level", requestPlacement: true },
    });

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: { mode: "direct", test: { kind: "course" } } },
    });

    await expect(getSteps(goal.id)).resolves.toContain("placement");

    await answerOnboardingQuestion({
      goalId: goal.id,
      input: { level: "basic", question: "level" },
    });

    await Promise.all(skills.map((skill) => lowGuessTapItems(skill.id)));

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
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

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: null },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);

    await itemFixture({
      content: choiceItemContent(),
      examBlueprintId: blueprint.id,
      skillId: skills[0]!.id,
    });

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: {
        placement: { mode: "offer", test: { kind: "focus", offer: { minutes: 6, questions: 6 } } },
      },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("records a cold offer once when a schedule moves onboarding past it", async () => {
    const user = await useLearner();

    const goal = await goalFixture({
      details: { answered: GOAL_QUESTIONS, level: "basic" },
      kind: "language",
      language: "pt",
      planRevealedAt: null,
      targetLanguage: `en-x-${randomUUID().slice(0, 5)}`,
      userId: user.id,
    });

    const offer = vi.spyOn(placementOffer, "readOnboardingPlacementOffer");

    const save = () =>
      answerOnboardingQuestion({
        goalId: goal.id,
        input: { dailyMinutes: 30, question: "schedule" },
      });

    await expect(save()).resolves.toMatchObject({ status: "saved" });
    await expect(save()).resolves.toMatchObject({ status: "saved" });
    expect(offer).not.toHaveBeenCalled();

    await Promise.all(
      vi.mocked(after).mock.calls.map(([task]) => (typeof task === "function" ? task() : task)),
    );

    const events = analytics.trackServerEvent.mock.calls.flat();

    expect(events.filter((event) => event.name === "Test Offer Deferred")).toMatchObject([
      {
        properties: {
          attempt_id: null,
          goal_id: goal.id,
          part: 1,
          parts: 1,
          questions: 12,
          surface: "onboarding",
          test: "language",
        },
      },
    ]);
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

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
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

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { placement: { mode: "offer", test: { kind: "language" } } },
    });

    await expect(listOwed(user.id)).resolves.toStrictEqual([]);
  });

  it("shows the run writing the curriculum once it starts, to follow it live", async () => {
    await useLearner();
    const [goal] = await createGoal();
    await recordGoalGeneration({ generationId: "curriculum-run", goalId: goal?.id ?? "" });

    await expect(getOnboarding({ goalId: goal?.id ?? "" })).resolves.toMatchObject({
      onboarding: { generationId: "curriculum-run" },
    });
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

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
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

    await expect(getOnboarding({ goalId })).resolves.toMatchObject({
      onboarding: { libraryCourse: null },
    });

    await answerOnboardingQuestion({ goalId, input: { purpose: "overview", question: "purpose" } });
    await answerOnboardingQuestion({ goalId, input: { question: "targetDate", targetDate: null } });
    await answerOnboardingQuestion({ goalId, input: { level: "none", question: "level" } });

    await expect(getOnboarding({ goalId })).resolves.toMatchObject({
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

    await answerOnboardingQuestion({ goalId, input: { purpose: "work", question: "purpose" } });
    const afterPurpose = await getSteps(goalId);

    expect(afterPurpose.slice(0, 2)).toStrictEqual(["level", "role"]);

    await answerOnboardingQuestion({ goalId, input: { question: "role", role: null } });
    await answerOnboardingQuestion({ goalId, input: { question: "targetDate", targetDate: null } });
    await answerOnboardingQuestion({ goalId, input: { level: "basic", question: "level" } });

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

    await answerOnboardingQuestion({ goalId, input: { purpose: "work", question: "purpose" } });

    await answerOnboardingQuestion({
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

    await answerOnboardingQuestion({
      goalId,
      input: { purpose: "careerChange", question: "purpose" },
    });

    await answerOnboardingQuestion({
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

  it("saves the date and the schedule on the goal", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    const targetDate = `${new Date().getUTCFullYear() + 2}-03-31`;

    const dated = await answerOnboardingQuestion({
      goalId,
      input: { question: "targetDate", targetDate },
    });

    const scheduled = await answerOnboardingQuestion({
      goalId,
      input: {
        dailyMinutes: 45,
        question: "schedule",
        studyDays: [1, 2, 3, 4, 5],
        timeZone: "America/Sao_Paulo",
      },
    });

    expect([dated, scheduled]).toStrictEqual([
      { movedTo: null, status: "saved" },
      { movedTo: null, status: "saved" },
    ]);

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved).toMatchObject({ dailyMinutes: 45, timezone: "America/Sao_Paulo" });
    expect(saved.targetDate?.toISOString().slice(0, 10)).toBe(targetDate);
  });

  it("gives weekends their own time: more on Saturday, Sunday off", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    const scheduled = await answerOnboardingQuestion({
      goalId,
      input: {
        dailyMinutes: 120,
        question: "schedule",
        studyDays: [1, 2, 3, 4, 5, 6],
        weekendMinutes: 240,
      },
    });

    expect(scheduled).toStrictEqual({ movedTo: null, status: "saved" });

    const saved = await prisma.goal.findUniqueOrThrow({
      include: { plan: true },
      where: { id: goalId },
    });

    expect(saved.dailyMinutes).toBe(120);

    expect(saved.plan?.settings).toMatchObject({
      weekdayMinutes: [0, 120, 120, 120, 120, 120, 240],
    });
  });

  it("suggests more time a day once the goal's date is close", async () => {
    await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";
    const inThreeWeeks = new Date(Date.now() + 21 * MS_PER_DAY).toISOString().slice(0, 10);

    const undated = await getOnboarding({ goalId });

    await answerOnboardingQuestion({
      goalId,
      input: { question: "targetDate", targetDate: inThreeWeeks },
    });

    const dated = await getOnboarding({ goalId });

    expect(undated).toMatchObject({ onboarding: { recommendedMinutes: 15 } });
    expect(dated).toMatchObject({ onboarding: { recommendedMinutes: 60 } });
  });

  it("starts a public exam's time question from its own day, at what a big exam takes", async () => {
    const user = await useLearner();
    const inThreeWeeks = new Date(Date.now() + 21 * MS_PER_DAY);

    const blueprint = await examBlueprintFixture({ examDate: inThreeWeeks });

    const goal = await goalFixture({
      examBlueprintId: blueprint.id,
      kind: "exam",
      targetDate: null,
      userId: user.id,
    });

    await expect(getOnboarding({ goalId: goal.id })).resolves.toMatchObject({
      onboarding: { recommendedMinutes: 180 },
    });
  });

  it("starts a class test's time question short, typed or on material, also once its material is read into its own notice", async () => {
    const user = await useLearner();
    const inThreeDays = new Date(Date.now() + 3 * MS_PER_DAY);
    const inTenDays = new Date(Date.now() + 10 * MS_PER_DAY);

    const material = await examBlueprintFixture({ ownerId: user.id, visibility: "private" });

    const [fromMaterial, attached, typed] = await Promise.all([
      goalFixture({
        examBlueprintId: material.id,
        kind: "exam",
        targetDate: inThreeDays,
        userId: user.id,
      }),
      goalFixture({
        details: { materialIntent: "exam" },
        kind: "exam",
        targetDate: inTenDays,
        userId: user.id,
      }),
      goalFixture({
        details: { classTest: true },
        kind: "exam",
        targetDate: inTenDays,
        userId: user.id,
      }),
    ]);

    await expect(getOnboarding({ goalId: typed.id })).resolves.toMatchObject({
      onboarding: { recommendedMinutes: 30 },
    });

    await expect(getOnboarding({ goalId: fromMaterial.id })).resolves.toMatchObject({
      onboarding: { recommendedMinutes: 45 },
    });

    await expect(getOnboarding({ goalId: attached.id })).resolves.toMatchObject({
      onboarding: { recommendedMinutes: 30 },
    });
  });

  it("times the quick test as a language goal's level test, and other goals' placement", async () => {
    const user = await useLearner();

    const [language, learn] = await Promise.all([
      goalFixture({ kind: "language", targetLanguage: "en", userId: user.id }),
      goalFixture({ kind: "learn", userId: user.id }),
    ]);

    await expect(getOnboarding({ goalId: language.id })).resolves.toMatchObject({
      onboarding: { quickTestMinutes: 6 },
    });

    await expect(getOnboarding({ goalId: learn.id })).resolves.toMatchObject({
      onboarding: { quickTestMinutes: 4 },
    });
  });

  it("splits the day's time between goals typed together, the main one first", async () => {
    await useLearner({ plus: true });
    const onboardingId = randomUUID();

    const goals = await createGoal([
      draft({ details: { onboardingId, subject: "ENEM" }, kind: "exam", title: "Pass the ENEM" }),
      draft({
        details: { onboardingId, subject: "English" },
        kind: "language",
        targetLanguage: "en",
        title: "English",
      }),
    ]);

    const [main, other] = goals;
    const onboarding = await getOnboarding({ goalId: main?.id ?? "" });

    expect(onboarding).toMatchObject({
      onboarding: {
        goalIds: [main?.id, other?.id],
        timeChoices: expect.arrayContaining([
          { minutes: 60, split: { mine: 40, others: 1, rest: 20 } },
        ]),
      },
    });

    await answerOnboardingQuestion({
      goalId: main?.id ?? "",
      input: { dailyMinutes: 60, question: "schedule" },
    });

    const saved = await prisma.goal.findMany({
      orderBy: { createdAt: "asc" },
      where: { id: { in: [main?.id ?? "", other?.id ?? ""] } },
    });

    expect(saved.map((goal) => goal.dailyMinutes)).toStrictEqual([40, 20]);
  });

  it("refuses a day too short to give every goal typed together its minimum, saying the least it takes", async () => {
    await useLearner({ plus: true });
    const onboardingId = randomUUID();

    const goals = await createGoal([
      draft({ details: { onboardingId, subject: "ENEM" }, kind: "exam", title: "Pass the ENEM" }),
      draft({
        details: { onboardingId, subject: "English" },
        kind: "language",
        targetLanguage: "en",
        title: "English",
      }),
    ]);

    const ids = goals.map((goal) => goal.id);
    const [main] = ids;

    const read = () =>
      prisma.goal.findMany({ orderBy: { createdAt: "asc" }, where: { id: { in: ids } } });

    const before = await read();

    await expect(
      answerOnboardingQuestion({
        goalId: main ?? "",
        input: { dailyMinutes: 5, question: "schedule" },
      }),
    ).resolves.toStrictEqual({ goals: 2, minutes: 10, status: "dayTooShort" });

    await expect(
      answerOnboardingQuestion({
        goalId: main ?? "",
        input: { dailyMinutes: 30, question: "schedule", weekendMinutes: 5 },
      }),
    ).resolves.toStrictEqual({ goals: 2, minutes: 10, status: "dayTooShort" });

    await expect(read()).resolves.toStrictEqual(before);
  });

  it("saves the buddy on the profile and asks it only once", async () => {
    const user = await useLearner();
    const [goal] = await createGoal();
    const goalId = goal?.id ?? "";

    await answerOnboardingQuestion({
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

    await answerOnboardingQuestion({
      goalId,
      input: { knownSubjects: ["Língua Portuguesa"], level: null, question: "level" },
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).toMatchObject({ knownSubjects: ["Língua Portuguesa"] });
    expect(saved.details).not.toHaveProperty("level");
  });

  it("replaces the subjects the learner knows when they go back and answer again", async () => {
    await useLearner();
    const [goal] = await createGoal([draft({ kind: "exam", title: "Pass IELTS" })]);
    const goalId = goal?.id ?? "";

    await answerOnboardingQuestion({
      goalId,
      input: { knownSubjects: ["Listening", "Reading"], level: null, question: "level" },
    });

    await answerOnboardingQuestion({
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

    await answerOnboardingQuestion({ goalId, input: { level: "intermediate", question: "level" } });
    await answerOnboardingQuestion({ goalId, input: { level: null, question: "level" } });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(saved.details).not.toHaveProperty("level");
  });

  it("saves a civil service exam's target as its position, which research and the plan read", async () => {
    await useLearner();

    const [goal] = await createGoal([
      draft({ details: { examTarget: "position" }, kind: "exam", title: "Passar na PF" }),
    ]);

    const goalId = goal?.id ?? "";
    await answerOnboardingQuestion({ goalId, input: { question: "target", target: "Agente" } });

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

    await expect(getOnboarding({ goalId: goal.id })).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      answerOnboardingQuestion({
        goalId: goal.id,
        input: { purpose: "deep", question: "purpose" },
      }),
    ).resolves.toStrictEqual({ status: "notFound" });

    mockSession(null);

    await expect(getOnboarding({ goalId: goal.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });
});
