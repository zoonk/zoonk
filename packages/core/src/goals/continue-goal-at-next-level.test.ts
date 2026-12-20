import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { trackServerEvent } from "../analytics/server";
import { loadGoalCurriculumInputs } from "../library/curriculum/goal-curriculum-inputs";
import { courseGoalFixture } from "../view-models/_test-utils/course-goal";
import { continueGoalAtNextLevel } from "./continue-goal-at-next-level";
import { findGoalClarifications } from "./find-goal-clarifications";
import { startGoalAudienceBuild } from "./goal-audience-build";
import { startCoursePath } from "./start-course-goal";

const SAVED_PATH = { inputsKey: "stages:saved" };

async function setup(options: Omit<Parameters<typeof courseGoalFixture>[0], "userId"> = {}) {
  const user = await userFixture();
  const fixture = await courseGoalFixture({ ...options, userId: user.id });

  await Promise.all([
    learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id }),
    prisma.plan.update({ data: SAVED_PATH, where: { id: fixture.plan.id } }),
  ]);

  mockSession(user.id);
  return { ...fixture, user };
}

const FINISHED = ["done", "done", "testedOut", "done"] as const;

describe(continueGoalAtNextLevel, () => {
  it("requires a session, the learner's own goal and a finished plan", async () => {
    const { goal } = await setup({ statuses: ["done", "done", "todo", "todo"] });

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toStrictEqual({
      status: "notFinished",
    });

    mockSession(null);

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toStrictEqual({
      status: "unauthorized",
    });

    const other = await userFixture();
    mockSession(other.id);

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toStrictEqual({ status: "notFound" });
  });

  it("starts the course's next level without copying the finished goal's schedule", async () => {
    const { course, goal, plan, user } = await setup({
      details: {
        level: "none",
        onboardingId: "onboarding-1",
        purpose: "overview",
        reason: "Curious",
      },
      statuses: [...FINISHED],
    });

    await prisma.plan.update({
      data: { settings: { weekdayMinutes: [0, 20, 20, 20, 20, 20, 0] } },
      where: { id: plan.id },
    });

    const flush = runDeferredWork();

    const result = await continueGoalAtNextLevel(goal.id);
    const next = result.status === "created" ? result.goal : null;
    await flush();

    expect(trackServerEvent).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({
        distinctId: user.id,
        name: "Goal Reached",
        properties: { days: 0, goal_id: goal.id },
        shared: expect.objectContaining({ goal_kind: "learn" }),
      }),
    );

    expect(next).toMatchObject({
      isActive: true,
      kind: "learn",
      primaryCourseId: course.id,
      prompt: goal.prompt,
      title: "Quantum physics",
    });

    expect(next?.details).toStrictEqual({
      courseLevel: "beginner",
      level: "basic",
      purpose: "deep",
      reason: "Curious",
    });

    const [finished, profile] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      prisma.userLearningProfile.findUniqueOrThrow({ where: { userId: user.id } }),
    ]);

    expect(finished.status).toBe("completed");
    expect(profile.activeGoalId).toBe(next?.id);

    await expect(
      prisma.goal.findUniqueOrThrow({ include: { plan: true }, where: { id: next?.id } }),
    ).resolves.toMatchObject({
      plan: { settings: expect.not.objectContaining({ weekdayMinutes: expect.anything() }) },
      replacesGoalId: goal.id,
    });

    await prisma.userLearningProfile.update({
      data: { activeGoalId: goal.id },
      where: { userId: user.id },
    });

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toMatchObject({
      goal: { id: next?.id, isActive: true },
      status: "existing",
    });

    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(2);
  });

  it.each(["practitioner", null] as const)(
    "builds a practitioner's next level with their inherited audience and choice (%s)",
    async (audienceChoice) => {
      const { goal } = await setup({ statuses: [...FINISHED] });

      await prisma.goal.update({
        data: { audience: "practitioner", audienceChoice, subjectIsDiscipline: true },
        where: { id: goal.id },
      });

      const result = await continueGoalAtNextLevel(goal.id);

      if (result.status !== "created") {
        throw new Error(`Expected a continuation, received ${result.status}`);
      }

      await expect(startGoalAudienceBuild(result.goal.id)).resolves.toBe("practitioner");

      await expect(
        prisma.goal.findUniqueOrThrow({ where: { id: result.goal.id } }),
      ).resolves.toMatchObject({
        audience: "practitioner",
        audienceChoice,
        subjectIsDiscipline: true,
      });
    },
  );

  it("continues a bounded goal as the same ask one band deeper, under its own name and answers", async () => {
    const { goal, user } = await setup({
      details: { breadth: "bounded" },
      statuses: [...FINISHED],
    });

    const turns = [{ answer: "Event horizons", choices: [], question: "Which part?" }];
    const card = await onboardingDraftFixture({ clarifications: turns, userId: user.id });

    await prisma.goal.update({
      data: {
        displayName: "Black holes",
        onboardingDraftId: card.id,
        onboardingPlace: 0,
        title: "Understand black holes",
      },
      where: { id: goal.id },
    });

    const result = await continueGoalAtNextLevel(goal.id);
    const next = result.status === "created" ? result.goal : null;

    expect(next).toMatchObject({ displayName: "Black holes", title: "Understand black holes" });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: next?.id } });

    expect(saved).toMatchObject({ details: { breadth: "bounded", courseLevel: "beginner" } });
    await expect(findGoalClarifications(saved)).resolves.toStrictEqual(turns);
  });

  it("continues a goal once, whatever the learner later writes in the next goal's details", async () => {
    const { goal, user } = await setup({ statuses: [...FINISHED] });
    const first = await continueGoalAtNextLevel(goal.id);
    const next = first.status === "created" ? first.goal : null;

    await prisma.goal.update({ data: { details: {} }, where: { id: next?.id } });

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toMatchObject({
      goal: { id: next?.id },
      status: "existing",
    });

    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(2);
  });

  it("creates one next goal when the same goal is continued twice at once", async () => {
    const { goal, user } = await setup({ statuses: [...FINISHED] });

    const results = await Promise.all([
      continueGoalAtNextLevel(goal.id),
      continueGoalAtNextLevel(goal.id),
    ]);

    expect(results.map((result) => result.status).toSorted()).toStrictEqual([
      "created",
      "existing",
    ]);

    expect(new Set(results.map((result) => "goal" in result && result.goal.id)).size).toBe(1);

    await expect(prisma.goal.count({ where: { userId: user.id } })).resolves.toBe(2);

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      status: "completed",
    });
  });

  it("has no next level at the top of the course, nor for goals that aren't about learning", async () => {
    const { beginner, course, goal } = await setup({ statuses: [...FINISHED] });

    await prisma.courseChapter.delete({
      where: { courseId_chapterId: { chapterId: beginner.id, courseId: course.id } },
    });

    await prisma.courseChapter.updateMany({
      data: { level: "advanced" },
      where: { courseId: course.id },
    });

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toStrictEqual({
      status: "noNextLevel",
    });

    const exam = await setup({ statuses: [...FINISHED] });
    await prisma.goal.update({ data: { kind: "exam" }, where: { id: exam.goal.id } });

    await expect(continueGoalAtNextLevel(exam.goal.id)).resolves.toStrictEqual({
      status: "noNextLevel",
    });

    const unchanged = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(unchanged.status).toBe("active");
  });

  it.each(["direct", "unlinked"] as const)(
    "keeps a %s course start at the next level",
    async (start) => {
      const user = await userFixture();

      const fixture = await courseGoalFixture({
        details: { courseStart: { chapterId: null } },
        statuses: ["done", "done", "testedOut", "done"],
        userId: user.id,
      });

      const source =
        start === "unlinked" ? await courseFixture({ isPublished: true, language: "pt" }) : null;

      await Promise.all([
        prisma.course.update({ data: { isPublished: true }, where: { id: fixture.course.id } }),
        prisma.plan.update({ data: SAVED_PATH, where: { id: fixture.plan.id } }),
      ]);

      if (source) {
        const second = await courseFixture({ isPublished: true });

        await prisma.goal.update({
          data: { details: {}, sourceCourseId: source.id },
          where: { id: fixture.goal.id },
        });

        await prisma.plan.update({
          data: {
            graph: {
              skills: fixture.skills.map((skill, index) => ({
                courseIds: [index === 0 ? second.id : fixture.course.id],
                lessons: 1,
                name: skill.name,
                round: 0,
                skillId: skill.id,
              })),
            },
          },
          where: { id: fixture.plan.id },
        });
      }

      await learningProfileFixture({
        activeGoalId: fixture.goal.id,
        homeCountry: "BR",
        userId: user.id,
      });

      mockSession(user.id);

      const result = await continueGoalAtNextLevel(fixture.goal.id);
      const next = result.status === "created" ? result.goal : null;
      const row = await prisma.goal.findUniqueOrThrow({ where: { id: next?.id ?? "" } });
      const inputs = await loadGoalCurriculumInputs(row.id);

      expect({
        contentCountry: row.contentCountry,
        courseStart: (row.details as Record<string, unknown>).courseStart ?? null,
        sourceCourseId: row.sourceCourseId,
        startedCourseId: inputs?.startedCourse?.id ?? null,
        unpinnedSource: inputs?.sourceCourse ?? null,
      }).toStrictEqual({
        contentCountry: fixture.course.country,
        courseStart: { chapterId: null },
        sourceCourseId: source?.id ?? null,
        startedCourseId: fixture.course.id,
        unpinnedSource: null,
      });

      await expect(
        startCoursePath({ courseId: source?.id ?? fixture.course.id, input: { language: "pt" } }),
      ).resolves.toMatchObject({ goal: { id: row.id }, status: "existing" });
    },
  );
});
