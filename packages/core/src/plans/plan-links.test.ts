import { prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import { getOnboarding } from "../view-models/onboarding/get-onboarding";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeOwnLevel } from "./change-own-level";
import { createGoalPlan } from "./create-goal-plan";
import { DAILY_TIME_CHOICES } from "./daily-minutes";
import { getPlanLink } from "./get-plan-link";
import { startGoalFromPlanLink } from "./start-goal-from-plan-link";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");

async function setup(subjectIsDiscipline = false) {
  const [owner, course] = await Promise.all([
    userFixture(),
    courseFixture({ description: "How markets set prices", title: "How the stock market works" }),
  ]);

  const library = await planLibraryFixture({
    phases: ["Basics", "Advanced"],
    skills: [{ lessons: 2 }, { lessons: 1, phase: 1 }],
  });

  const secret = await skillFixture({
    name: "My company's budget review",
    ownerId: owner.id,
    visibility: "private",
  });

  const { goal, plan } = await unplannedGoalFixture({
    primaryCourseId: course.id,
    prompt: "I need this for my job at Acme before my review",
    subjectIsDiscipline,
    title: "Markets for my Acme review",
    userId: owner.id,
  });

  const graph = {
    phases: [...library.graph.phases, { milestone: null, name: "Acme review" }],
    skills: [
      // What a skill settles in the owner's question isn't the visitor's question.
      ...library.graph.skills.map((skill) => ({
        ...skill,
        goalConnection: "Settles Acme's review.",
      })),
      { area: null, lessons: 2, name: secret.name, phase: 2, skillId: secret.id, weight: null },
    ],
  };

  await createGoalPlan({ goalId: goal.id, graph });

  return { course, goal, library, owner, plan, secret };
}

describe("plan links", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows anyone the subject and the plan's shape, never the owner's goal or private skills", async () => {
    const { plan, secret } = await setup();
    mockSession(null);

    const link = await getPlanLink(plan.id);

    expect(link).toStrictEqual({
      dailyTimes: DAILY_TIME_CHOICES,
      outline: {
        goalKind: "learn",
        hours: 0.4,
        language: "en",
        phases: [
          { hours: 0.3, milestone: "Can do Basics", name: "Basics" },
          { hours: 0.1, milestone: "Can do Advanced", name: "Advanced" },
        ],
        skillCount: 2,
        subject: { description: "How markets set prices", title: "How the stock market works" },
        targetLanguage: null,
      },
      owner: null,
      status: "ready",
    });

    const text = JSON.stringify(link);

    expect(text).not.toContain("Acme");
    expect(text).not.toContain(secret.id);
  });

  it("tells the owner the link is theirs", async () => {
    const { goal, owner, plan } = await setup();
    mockSession(owner.id);

    await expect(getPlanLink(plan.id)).resolves.toMatchObject({
      owner: { goalId: goal.id },
      status: "ready",
    });

    await expect(getPlanLink("not-a-plan")).resolves.toStrictEqual({ status: "notFound" });
  });

  it("starts the visitor's own discipline goal from the plan's public structure", async () => {
    const { course, library, plan, secret } = await setup(true);
    const visitor = await userFixture();
    mockSession(visitor.id);

    const result = await startGoalFromPlanLink({
      input: { dailyMinutes: 20, timeZone: "UTC" },
      planId: plan.id,
    });

    expect(result).toMatchObject({
      goal: {
        audience: { built: "general", choice: null },
        dailyMinutes: 20,
        isActive: true,
        kind: "learn",
        primaryCourseId: course.id,
        title: "How the stock market works",
      },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    const copy = await prisma.plan.findUniqueOrThrow({
      include: { items: true },
      where: { goalId },
    });

    expect(copy.graph).toMatchObject({ skills: library.graph.skills });
    expect(JSON.stringify(copy.graph)).not.toContain("Acme");
    expect(copy.items.map((item) => item.skillId)).not.toContain(secret.id);
    expect(copy.items.filter((item) => item.kind === "lesson")).toHaveLength(3);

    const own = await prisma.goal.findUniqueOrThrow({ where: { id: goalId } });

    expect(own).toMatchObject({
      audience: null,
      prompt: "How the stock market works",
      subjectIsDiscipline: true,
      userId: visitor.id,
    });

    const questions = await getOnboarding({ goalId });

    expect(questions.status === "ready" && questions.onboarding.steps).not.toContain("schedule");
  });

  it("copies practitioner lessons while letting the visitor choose their own audience", async () => {
    const [owner, visitor, course, skill, lesson] = await Promise.all([
      userFixture(),
      userFixture(),
      courseFixture({ audience: "practitioner", title: "Market Microstructure" }),
      skillFixture({ audience: "practitioner", name: "Estimate market impact" }),
      libraryLessonFixture({ title: "Estimate market impact from order book depth" }),
    ]);

    const { goal, plan } = await unplannedGoalFixture({
      audience: "practitioner",
      audienceBuildStartedAt: NOW,
      audienceEvidenceHash: "owner-background-evidence",
      audienceJudgedPractitioner: true,
      primaryCourseId: course.id,
      subjectIsDiscipline: true,
      userId: owner.id,
    });

    await lessonSkillFixture({ lessonId: lesson.id, skillId: skill.id });

    await createGoalPlan({
      goalId: goal.id,
      graph: {
        phases: [{ milestone: null, name: "Trading Costs" }],
        skills: plannedSkills([skill]),
      },
    });

    const input = { audience: "general", timeZone: "UTC" } as const;
    mockSession(owner.id);

    await expect(changeOwnLevel({ goalId: goal.id, input })).resolves.toMatchObject({
      ownLevel: {
        audienceChange: { effect: { audience: { after: "general", before: "practitioner" } } },
      },
      status: "ready",
    });

    mockSession(visitor.id);

    const result = await startGoalFromPlanLink({
      input: { dailyMinutes: 20, timeZone: "UTC" },
      planId: plan.id,
    });

    expect(result).toMatchObject({
      goal: { audience: { built: "practitioner", choice: null, rebuild: "none", switching: null } },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    const copy = await prisma.goal.findUniqueOrThrow({
      include: { plan: { include: { items: true } } },
      where: { id: goalId },
    });

    expect(copy).toMatchObject({
      audience: "practitioner",
      audienceBuildStartedAt: null,
      audienceChoice: null,
      audienceEvidenceHash: null,
      audienceJudgedPractitioner: null,
      userId: visitor.id,
    });

    expect(copy.plan?.items).toContainEqual(expect.objectContaining({ lessonId: lesson.id }));

    await expect(changeOwnLevel({ goalId, input })).resolves.toMatchObject({
      ownLevel: {
        audienceChange: { effect: { audience: { after: "general", before: "practitioner" } } },
      },
      status: "ready",
    });

    await expect(listOwed(visitor.id)).resolves.toContainEqual({
      input: { audience: "general", goalId },
      key: goalId,
      kind: "rebuildGoalCurriculum",
    });
  });

  it("leaves the audience unset when the link has no public curriculum", async () => {
    const [owner, visitor] = await Promise.all([userFixture(), userFixture()]);

    const { plan } = await unplannedGoalFixture({
      audience: "practitioner",
      subjectIsDiscipline: true,
      userId: owner.id,
    });

    mockSession(visitor.id);

    await expect(
      startGoalFromPlanLink({ input: { dailyMinutes: 20, title: "Markets" }, planId: plan.id }),
    ).resolves.toMatchObject({
      goal: { audience: { built: "general", choice: null } },
      status: "created",
    });
  });

  it("asks the time a day of a start that didn't choose one", async () => {
    const { plan } = await setup();
    const visitor = await userFixture();
    mockSession(visitor.id);

    const result = await startGoalFromPlanLink({ input: { timeZone: "UTC" }, planId: plan.id });

    expect(result).toMatchObject({ goal: { audience: null, dailyMinutes: 15 }, status: "created" });

    const questions = await getOnboarding({
      goalId: result.status === "created" ? result.goal.id : "",
    });

    expect(questions.status === "ready" && questions.onboarding.steps).toContain("schedule");
  });

  it("keeps an exam read from the owner's private material to the owner", async () => {
    const { goal, owner, plan } = await setup();

    const exam = await examBlueprintFixture({
      identityKey: `private:${owner.id}:acme-certification`,
      name: "Acme certification",
      ownerId: owner.id,
      visibility: "private",
    });

    await Promise.all([
      prisma.goal.update({
        data: { examBlueprintId: exam.id, kind: "exam", primaryCourseId: null },
        where: { id: goal.id },
      }),
      prisma.plan.update({
        data: { phases: [{ kind: "foundations" }, { kind: "gaps" }, { kind: "finalStretch" }] },
        where: { id: plan.id },
      }),
    ]);

    const visitor = await userFixture();
    mockSession(visitor.id);

    const link = await getPlanLink(plan.id);

    // The link shows the curriculum's phases, never the owner's calendar stretches before the exam.
    expect(link).toMatchObject({ outline: { goalKind: "exam", subject: null } });

    expect(link.status === "ready" && link.outline.phases).toStrictEqual([
      { hours: 0.3, milestone: "Can do Basics", name: "Basics" },
      { hours: 0.1, milestone: "Can do Advanced", name: "Advanced" },
    ]);

    expect(JSON.stringify(link)).not.toContain("Acme");

    await expect(
      startGoalFromPlanLink({
        input: { dailyMinutes: 20, timeZone: "UTC", title: "Certification" },
        planId: plan.id,
      }),
    ).resolves.toMatchObject({
      goal: { examBlueprintId: null, kind: "exam", title: "Certification" },
      status: "created",
    });
  });

  it("needs a session, and a title when the link has no public subject", async () => {
    const { goal, owner, plan } = await setup();

    mockSession(null);

    await expect(
      startGoalFromPlanLink({ input: { dailyMinutes: 20 }, planId: plan.id }),
    ).resolves.toStrictEqual({ status: "unauthorized" });

    await prisma.goal.update({ data: { primaryCourseId: null }, where: { id: goal.id } });
    const visitor = await userFixture();
    mockSession(visitor.id);

    await expect(
      startGoalFromPlanLink({ input: { dailyMinutes: 20 }, planId: plan.id }),
    ).resolves.toStrictEqual({ status: "titleRequired" });

    mockSession(owner.id);

    await expect(
      startGoalFromPlanLink({ input: { dailyMinutes: 20 }, planId: plan.id }),
    ).resolves.toMatchObject({ goal: { id: goal.id }, status: "owner" });
  });
});
