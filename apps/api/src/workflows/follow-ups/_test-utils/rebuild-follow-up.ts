import { generateWholeSkillGraph } from "@zoonk/ai/tasks/curriculum/skill-graph-calls";
import { type GoalSkillGraph } from "@zoonk/core/library/curriculum/save-goal-skills";
import { answerPathOnboardingQuestion } from "@zoonk/core/view-models/onboarding/answer-onboarding-question";
import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { goalFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { chapterSkillFixture, courseBandsFixture } from "@zoonk/testing/fixtures/library-chapters";
import { aiOrganizationFixture } from "@zoonk/testing/fixtures/orgs";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { NextRequest } from "next/server";
import { expect, vi } from "vitest";
import { getRun } from "workflow/api";
import { mockSession } from "../../../../../../packages/core/src/_test-utils/mock-session";
import { createSetUpGoalPlan } from "../../../../../../packages/core/src/plans/_test-utils/set-up-plan";
import { POST as retryGoal } from "../../../app/v1/goals/[goalId]/generations/route";
import { startOnce } from "../../_shared/run-token";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { followUpsWorkflow, getFollowUpsToken } from "../follow-ups-workflow";

export const WAIT = { timeout: 10_000 };

export const CAUSE = {
  correctAnswer: "since",
  language: "en",
  learnerAnswer: "for",
  misconception: "",
  question: "I've lived here ___ 2020.",
  recentAccuracy: "3 of 5 right",
};

export async function savedGoal() {
  const user = await userFixture();
  const organization = await aiOrganizationFixture();

  const course = await courseFixture({
    imageUrl: "https://blob.test/course.webp",
    organizationId: organization.id,
  });

  const [band] = await courseBandsFixture({ courseId: course.id, levels: ["beginner"] });

  if (!band) {
    throw new Error("Expected an outlined band");
  }

  const { chapter, lesson, skill } = band;
  await chapterSkillFixture({ chapterId: chapter.id, skillId: skill.id });
  await prisma.chapter.update({ data: { outlineStatus: "completed" }, where: { id: chapter.id } });
  await prisma.lesson.update({ data: { contentStatus: "completed" }, where: { id: lesson.id } });

  const opening = {
    course: { countrySpecific: false, id: course.id, key: "course", title: course.title },
    skill: {
      area: "Foundations",
      description: skill.description,
      estimatedLessons: 1,
      id: skill.id,
      key: "skill",
      level: "beginner" as const,
      name: skill.name,
    },
  };

  const goal = await goalFixture({
    curriculumQuestions: ["purpose", "level"],
    details: {
      answered: ["purpose", "level", "placement", "schedule", "buddy", "targetDate"],
      level: "basic",
      onboardingId: crypto.randomUUID(),
      purpose: "overview",
    },
    openingLessonId: lesson.id,
    openingSkill: opening,
    planRevealedAt: null,
    userId: user.id,
  });

  const planGraph = {
    phases: [{ milestone: null, name: "Overview" }],
    skills: plannedSkills([skill]).map((entry) => ({ ...entry, courseIds: [course.id] })),
  };

  await createSetUpGoalPlan({ goalId: goal.id, graph: planGraph });

  const graph: GoalSkillGraph = {
    courses: [{ countrySpecific: false, key: "course", levels: ["beginner"], title: course.title }],
    estimatedHours: 0.1,
    phases: [{ estimatedHours: 0.1, milestone: "Use the idea", title: "Deep foundations" }],
    skills: [
      {
        area: "Foundations",
        course: "course",
        description: skill.description,
        estimatedLessons: 1,
        examWeight: null,
        key: "skill",
        level: "beginner",
        name: skill.name,
        outcome: false,
        phase: 1,
        prerequisites: [],
        topics: [],
      },
    ],
  };

  mockSession(user.id);

  vi.mocked(generateWholeSkillGraph).mockImplementation(async () => ({
    ...taskResult(graph),
    repaired: [],
  }));

  return { course, goal, lesson, planGraph, skill, user };
}

export async function editPurpose(goalId: string) {
  await answerPathOnboardingQuestion({ goalId, input: { purpose: "deep", question: "purpose" } });

  const row = await prisma.followUp.findFirstOrThrow({
    where: { key: goalId, kind: "rebuildGoalCurriculum" },
  });

  return { id: row.id, revision: row.revision };
}

export async function dispatch(userId: string) {
  const runId = await startOnce(followUpsWorkflow, [{ userId }], getFollowUpsToken(userId));

  await expect(getRun(runId).returnValue).resolves.toBeUndefined();

  return runId;
}

const HTTP_ACCEPTED = 202;

export async function goalRun(goalId: string) {
  await vi.waitFor(async () => {
    const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(goal.generationRunId).not.toBeNull();
  }, WAIT);

  const goal = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

  if (!goal.generationRunId) {
    throw new Error("Expected goal.generationRunId");
  }

  return getRun(goal.generationRunId);
}

export async function retry(goalId: string) {
  const response = await retryGoal(
    new NextRequest(`http://localhost/v1/goals/${goalId}/generations`, { method: "POST" }),
    { params: Promise.resolve({ goalId }) },
  );

  expect(response.status).toBe(HTTP_ACCEPTED);

  const result: unknown = await response.json();

  if (
    typeof result !== "object" ||
    result === null ||
    !("generationId" in result) ||
    typeof result.generationId !== "string"
  ) {
    throw new Error("Expected generationId in retry response");
  }

  return getRun(result.generationId);
}
