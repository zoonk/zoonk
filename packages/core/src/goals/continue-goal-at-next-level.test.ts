import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { runDeferredWork } from "../_test-utils/deferred-work";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { trackServerEvent } from "../analytics/server";
import { loadGoalCurriculumInputs } from "../library/curriculum/goal-curriculum-inputs";
import { courseGoalFixture } from "../view-models/_test-utils/course-goal";
import { continueGoalAtNextLevel } from "./continue-goal-at-next-level";
import { findGoalClarifications } from "./find-goal-clarifications";
import { startGoalAudienceBuild } from "./goal-audience-build";
import { startCoursePath } from "./start-course-goal";

const SAVED_PATH = { inputsKey: "stages:3:saved" };

async function setup(options: Omit<Parameters<typeof courseGoalFixture>[0], "userId"> = {}) {
  const user = await userFixture();
  const fixture = await courseGoalFixture({ ...options, userId: user.id });

  await Promise.all([
    learningProfileFixture({ activeGoalId: fixture.goal.id, userId: user.id }),
    db.update(tables.plans).set(SAVED_PATH).where(eq(tables.plans.id, fixture.plan.id)),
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

    await signInLearner();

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

    await db
      .update(tables.plans)
      .set({ settings: { weekdayMinutes: [0, 20, 20, 20, 20, 20, 0] } })
      .where(eq(tables.plans.id, plan.id));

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
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
      db.query.userLearningProfiles.findFirst({ where: { userId: user.id } }).then(foundRow),
    ]);

    expect(finished.status).toBe("completed");
    expect(profile.activeGoalId).toBe(next?.id);

    await expect(
      db.query.goals
        .findFirst({ where: { id: foundRow(next).id }, with: { plan: true } })
        .then(foundRow),
    ).resolves.toMatchObject({
      plan: { settings: expect.not.objectContaining({ weekdayMinutes: expect.anything() }) },
      replacesGoalId: goal.id,
    });

    await db
      .update(tables.userLearningProfiles)
      .set({ activeGoalId: goal.id })
      .where(eq(tables.userLearningProfiles.userId, user.id));

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toMatchObject({
      goal: { id: next?.id, isActive: true },
      status: "existing",
    });

    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(2);
  });

  it.each(["practitioner", null] as const)(
    "builds a practitioner's next level with their inherited audience and choice (%s)",
    async (audienceChoice) => {
      const { goal } = await setup({ statuses: [...FINISHED] });

      await db
        .update(tables.goals)
        .set({ audience: "practitioner", audienceChoice, subjectIsDiscipline: true })
        .where(eq(tables.goals.id, goal.id));

      const result = await continueGoalAtNextLevel(goal.id);

      if (result.status !== "created") {
        throw new Error(`Expected a continuation, received ${result.status}`);
      }

      await expect(startGoalAudienceBuild(result.goal.id)).resolves.toBe("practitioner");

      await expect(
        db.query.goals.findFirst({ where: { id: result.goal.id } }).then(foundRow),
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

    await db
      .update(tables.goals)
      .set({
        displayName: "Black holes",
        onboardingDraftId: card.id,
        onboardingPlace: 0,
        title: "Understand black holes",
      })
      .where(eq(tables.goals.id, goal.id));

    const result = await continueGoalAtNextLevel(goal.id);
    const next = result.status === "created" ? result.goal : null;

    expect(next).toMatchObject({ displayName: "Black holes", title: "Understand black holes" });

    const saved = foundRow(await db.query.goals.findFirst({ where: { id: foundRow(next).id } }));

    expect(saved).toMatchObject({ details: { breadth: "bounded", courseLevel: "beginner" } });
    await expect(findGoalClarifications(saved)).resolves.toStrictEqual(turns);
  });

  it("continues a goal once, whatever the learner later writes in the next goal's details", async () => {
    const { goal, user } = await setup({ statuses: [...FINISHED] });
    const first = await continueGoalAtNextLevel(goal.id);
    const next = first.status === "created" ? first.goal : null;

    await db
      .update(tables.goals)
      .set({ details: {} })
      .where(eq(tables.goals.id, foundRow(next).id));

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toMatchObject({
      goal: { id: next?.id },
      status: "existing",
    });

    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(2);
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

    await expect(db.$count(tables.goals, eq(tables.goals.userId, user.id))).resolves.toBe(2);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ status: "completed" });
  });

  it("has no next level at the top of the course, nor for goals that aren't about learning", async () => {
    const { beginner, course, goal } = await setup({ statuses: [...FINISHED] });

    await db
      .delete(tables.courseChapters)
      .where(matching.courseChapters({ chapterId: beginner.id, courseId: course.id }));

    await db
      .update(tables.courseChapters)
      .set({ level: "advanced" })
      .where(eq(tables.courseChapters.courseId, course.id));

    await expect(continueGoalAtNextLevel(goal.id)).resolves.toStrictEqual({
      status: "noNextLevel",
    });

    const exam = await setup({ statuses: [...FINISHED] });
    await db.update(tables.goals).set({ kind: "exam" }).where(eq(tables.goals.id, exam.goal.id));

    await expect(continueGoalAtNextLevel(exam.goal.id)).resolves.toStrictEqual({
      status: "noNextLevel",
    });

    const unchanged = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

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
        db
          .update(tables.courses)
          .set({ isPublished: true })
          .where(eq(tables.courses.id, fixture.course.id)),
        db.update(tables.plans).set(SAVED_PATH).where(eq(tables.plans.id, fixture.plan.id)),
      ]);

      if (source) {
        const second = await courseFixture({ isPublished: true });

        await db
          .update(tables.goals)
          .set({ details: {}, sourceCourseId: source.id })
          .where(eq(tables.goals.id, fixture.goal.id));

        await db
          .update(tables.plans)
          .set({
            graph: {
              skills: plannedSkills(
                fixture.skills.map((skill, index) => ({
                  ...skill,
                  courseIds: [index === 0 ? second.id : fixture.course.id],
                })),
              ),
            },
          })
          .where(eq(tables.plans.id, fixture.plan.id));
      }

      await learningProfileFixture({
        activeGoalId: fixture.goal.id,
        homeCountry: "BR",
        userId: user.id,
      });

      mockSession(user.id);

      const result = await continueGoalAtNextLevel(fixture.goal.id);
      const next = result.status === "created" ? result.goal : null;
      const row = foundRow(await db.query.goals.findFirst({ where: { id: next?.id ?? "" } }));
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
