import { countRows, found, prisma } from "@zoonk/db";
import { courseFixture } from "@zoonk/testing/fixtures/courses";
import { plannedSkills } from "@zoonk/testing/fixtures/goals";
import { catalogCourseFixture } from "@zoonk/testing/fixtures/library-courses";
import { lessonSkillFixture, libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import { createPathGoals } from "../goals/create-goals";
import { getPathOnboarding } from "../view-models/onboarding/get-onboarding";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { changeOwnLevel } from "./change-own-level";
import { createGoalPath } from "./create-goal-plan";
import { getPathLink } from "./get-plan-link";
import { startGoalFromPathLink } from "./start-goal-from-plan-link";

/** Before other tests' learning events, so their pace never changes these plans. */
const NOW = new Date("2020-09-28T12:00:00Z");

async function setup(subjectIsDiscipline = false) {
  const [owner, course] = await Promise.all([
    userFixture(),
    courseFixture({ description: "How markets set prices", title: "How the stock market works" }),
  ]);

  const library = await planLibraryFixture({
    rounds: ["Basics", "Advanced"],
    skills: [{ lessons: 2 }, { lessons: 1, round: 1 }],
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
    skills: [
      // What a skill settles in the owner's question isn't the visitor's question.
      ...library.graph.skills.map((skill) => ({
        ...skill,
        goalConnection: "Settles Acme's review.",
      })),
      { area: null, lessons: 2, name: secret.name, round: 2, skillId: secret.id, weight: null },
    ],
  };

  await createGoalPath({ goalId: goal.id, graph });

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

    const link = await getPathLink(plan.id);

    expect(link).toMatchObject({
      outline: {
        goalKind: "learn",
        language: "en",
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

  it("counts the lessons and the time of the stages it lists, whatever the course or exam has written", async () => {
    const [{ goal, plan }, { course }, exam] = await Promise.all([
      setup(),
      catalogCourseFixture({ lessonCounts: [5] }),
      examBlueprintFixture({ visibility: "public" }),
    ]);

    mockSession(null);
    const outline = { estimatedMinutes: 12, lessons: 3, stages: [{ lessons: 3 }] };

    await expect(getPathLink(plan.id)).resolves.toMatchObject({ outline });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        examBlueprintId: exam.id,
        kind: "exam",
        primaryCourseId: course.id,
      }),
    );

    await expect(getPathLink(plan.id)).resolves.toMatchObject({
      outline: { ...outline, subject: { title: exam.name } },
    });
  });

  it("tells the owner the link is theirs", async () => {
    const { goal, owner, plan } = await setup();
    mockSession(owner.id);

    await expect(getPathLink(plan.id)).resolves.toMatchObject({
      owner: { goalId: goal.id },
      status: "ready",
    });

    await expect(getPathLink("not-a-plan")).resolves.toStrictEqual({ status: "notFound" });
  });

  it("starts the visitor's own discipline goal from the plan's public structure", async () => {
    const { course, library, plan, secret } = await setup(true);
    const visitor = await userFixture();
    mockSession(visitor.id);

    const result = await startGoalFromPathLink({ input: { timeZone: "UTC" }, planId: plan.id });

    expect(result).toMatchObject({
      goal: {
        audience: { built: "general", choice: null },

        isActive: true,
        kind: "learn",
        primaryCourseId: course.id,
        title: "How the stock market works",
      },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    const copy = await prisma.orm.public.Plan.where({ goalId: goalId! })
      .include("items")
      .firstOrThrow();

    expect(copy.graph).toMatchObject({ skills: library.graph.skills });
    expect(JSON.stringify(copy.graph)).not.toContain("Acme");
    expect(copy.items.map((item) => item.skillId)).not.toContain(secret.id);
    expect(copy.items.filter((item) => item.kind === "lesson")).toHaveLength(3);

    const own = await prisma.orm.public.Goal.where({ id: goalId }).firstOrThrow();

    expect(own).toMatchObject({
      audience: null,
      prompt: "How the stock market works",
      subjectIsDiscipline: true,
      userId: visitor.id,
    });

    const questions = await getPathOnboarding({ goalId });

    expect(questions.status === "ready" && questions.onboarding.steps).not.toContain("schedule");
  });

  it("gives a lost start sent again its one goal, with the shared plan and what it owes", async () => {
    const { course, library, plan } = await setup();
    const visitor = await userFixture();
    mockSession(visitor.id);

    // Where a request that ends right after its write leaves the learner.
    const lost = await createPathGoals(
      {
        goals: [
          {
            kind: "learn",
            language: "en",
            primaryCourseId: course.id,
            prompt: course.title,
            title: course.title,
          },
        ],
        timeZone: "UTC",
      },
      { keptReading: { subjectIsDiscipline: false }, sourcePlanId: plan.id },
    );

    const goalId = lost.status === "created" ? lost.goals[0]?.id : undefined;

    await expect(listOwed(visitor.id)).resolves.toContainEqual({
      input: { goalId, platform: null },
      key: goalId,
      kind: "prepareGoal",
    });

    const input = { timeZone: "UTC" };

    const again = await Promise.all([
      startGoalFromPathLink({ input, planId: plan.id }),
      startGoalFromPathLink({ input, planId: plan.id }),
    ]);

    const same = { goal: { id: goalId, isActive: true }, status: "existing" };

    expect(again).toMatchObject([same, same]);

    await expect(countRows(prisma.orm.public.Goal.where({ userId: visitor.id }))).resolves.toBe(1);

    const copy = await prisma.orm.public.Plan.where({ goalId: goalId! })
      .include("items")
      .firstOrThrow();

    expect(copy.graph).toMatchObject({ skills: library.graph.skills });
    expect(copy.items.filter((item) => item.kind === "lesson")).toHaveLength(3);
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

    await createGoalPath({ goalId: goal.id, graph: { skills: plannedSkills([skill]) } });

    const input = { audience: "general", timeZone: "UTC" } as const;
    mockSession(owner.id);

    await expect(changeOwnLevel({ goalId: goal.id, input })).resolves.toMatchObject({
      ownLevel: {
        audienceChange: { effect: { audience: { after: "general", before: "practitioner" } } },
      },
      status: "ready",
    });

    mockSession(visitor.id);

    const result = await startGoalFromPathLink({ input: { timeZone: "UTC" }, planId: plan.id });

    expect(result).toMatchObject({
      goal: { audience: { built: "practitioner", choice: null, switching: null } },
      status: "created",
    });

    const goalId = result.status === "created" ? result.goal.id : "";

    const copy = await prisma.orm.public.Goal.where({ id: goalId })
      .include("plan", (planRows) => planRows.include("items"))
      .firstOrThrow();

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
      startGoalFromPathLink({ input: { title: "Markets" }, planId: plan.id }),
    ).resolves.toMatchObject({
      goal: { audience: { built: "general", choice: null } },
      status: "created",
    });
  });

  it("keeps an exam read from the owner's private material to the owner", async () => {
    const { goal, owner, plan } = await setup();

    const exam = await examBlueprintFixture({
      identityKey: `private:${owner.id}:acme-certification`,
      name: "Acme certification",
      ownerId: owner.id,
      visibility: "private",
    });

    await found(
      prisma.orm.public.Goal.where({ id: goal.id }).updateAll({
        examBlueprintId: exam.id,
        kind: "exam",
        primaryCourseId: null,
      }),
    );

    const visitor = await userFixture();
    mockSession(visitor.id);

    const link = await getPathLink(plan.id);

    expect(link).toMatchObject({ outline: { goalKind: "exam", lessons: 3, subject: null } });

    expect(link.status === "ready" && link.outline.stages).toStrictEqual([
      {
        lessons: 3,
        topics: [expect.objectContaining({ lessons: 2 }), expect.objectContaining({ lessons: 1 })],
      },
    ]);

    expect(JSON.stringify(link)).not.toContain("Acme");

    await expect(
      startGoalFromPathLink({
        input: { timeZone: "UTC", title: "Certification" },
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

    await expect(startGoalFromPathLink({ input: {}, planId: plan.id })).resolves.toStrictEqual({
      status: "unauthorized",
    });

    await found(prisma.orm.public.Goal.where({ id: goal.id }).updateAll({ primaryCourseId: null }));
    const visitor = await userFixture();
    mockSession(visitor.id);

    await expect(startGoalFromPathLink({ input: {}, planId: plan.id })).resolves.toStrictEqual({
      status: "titleRequired",
    });

    mockSession(owner.id);

    await expect(startGoalFromPathLink({ input: {}, planId: plan.id })).resolves.toMatchObject({
      goal: { id: goal.id },
      status: "owner",
    });
  });
});
