import { randomUUID } from "node:crypto";
import { type Goal, prisma } from "@zoonk/db";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import { loadGoalRebuild } from "../goals/_utils/goal-country-views";
import { getGoal } from "../goals/get-goal";
import { updateGoal } from "../goals/update-goal";
import { offerAudienceFromWindow } from "../sessions/_utils/audience-window-offer";
import { type ClosedLivingPlanWindow } from "../sessions/_utils/living-plan-window";
import { planLibraryFixture, unplannedGoalFixture } from "./_test-utils/plan-library";
import { writeAudienceProposal } from "./_utils/audience-change";
import { loadTodayPlanChange } from "./_utils/today-plan-change";
import { changeOwnLevel } from "./change-own-level";
import { createGoalPlan } from "./create-goal-plan";
import { decidePlanChange } from "./decide-plan-change";

const NOW = new Date("2020-09-28T12:00:00Z");
const TODAY = "2020-09-28";
const TIME_ZONE = "UTC";

type GoalAttrs = Partial<Pick<Goal, "audience" | "audienceChoice" | "subjectIsDiscipline">>;

async function setup(goalAttrs: GoalAttrs = {}) {
  const user = await userFixture();

  const library = await planLibraryFixture({
    phases: ["Basics"],
    skills: [
      { lessons: 1, phase: 0 },
      { lessons: 1, phase: 0 },
    ],
  });

  const { goal: created, plan } = await unplannedGoalFixture({
    details: { level: "none" },
    settings: { startDate: TODAY },
    userId: user.id,
  });

  await createGoalPlan({ goalId: created.id, graph: library.graph });

  const goal = await prisma.goal.update({
    data: { planRevealedAt: NOW, subjectIsDiscipline: true, ...goalAttrs },
    where: { id: created.id },
  });

  mockSession(user.id);

  return { goal, plan, user };
}

function propose({
  audience,
  day,
  evidence,
  goal,
  planId,
}: {
  audience: "general" | "practitioner";
  day?: string;
  evidence: Parameters<typeof writeAudienceProposal>[0]["evidence"];
  goal: Goal;
  planId: string;
}) {
  return prisma.$transaction(async (tx) => {
    const current = await tx.goal.findUniqueOrThrow({ where: { id: goal.id } });
    return writeAudienceProposal({ audience, day, evidence, goal: current, planId, tx });
  });
}

function decide(goalId: string, changeId: string, status: "applied" | "declined") {
  return decidePlanChange({
    changeId,
    goalId,
    input:
      status === "applied"
        ? { quote: null, status, timeZone: TIME_ZONE }
        : { status, timeZone: TIME_ZONE },
    trackAnalytics: false,
  });
}

function closedWindow(result: ClosedLivingPlanWindow["result"]): ClosedLivingPlanWindow {
  return { at: NOW.toISOString(), missedSkillIds: [], result, sessionDay: TODAY, streak: 1 };
}

function offerFromWindow({
  before = null,
  goal,
  planId,
  result,
}: {
  before?: ClosedLivingPlanWindow | null;
  goal: Goal;
  planId: string;
  result: ClosedLivingPlanWindow["result"];
}) {
  return prisma.$transaction((tx) =>
    offerAudienceFromWindow({
      before,
      goal: { ...goal, plan: { id: planId } },
      tx,
      window: closedWindow(result),
    }),
  );
}

async function makeDeeperScreen() {
  const lesson = await libraryLessonFixture();
  const step = await libraryStepFixture({ lessonId: lesson.id });
  return step.id;
}

async function askDeeper({
  goalId,
  libraryStepId,
  userId,
}: {
  goalId: string;
  libraryStepId?: string;
  userId: string;
}) {
  const screenId = libraryStepId ?? (await makeDeeperScreen());
  const thread = await prisma.lessonQuestionThread.create({ data: { kind: "lesson", userId } });

  await prisma.lessonQuestion.create({
    data: {
      contextKind: "lesson",
      contextSnapshot: {},
      goalId,
      libraryStepId: screenId,
      question: "I want to go deeper",
      requestFingerprint: randomUUID(),
      requestId: randomUUID(),
      suggestion: "deeper",
      threadId: thread.id,
    },
  });
}

describe("audience changes", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("accepting an offer saves the learner's choice and owes the rebuild, keeping the current lessons", async () => {
    const { goal, plan, user } = await setup({ audience: "practitioner" });

    const items = await prisma.planItem.findMany({
      orderBy: { id: "asc" },
      where: { planId: plan.id },
    });

    const finished = items[0];

    await prisma.planItem.update({
      data: { completedAt: NOW, status: "done" },
      where: { id: finished?.id ?? "" },
    });

    const offer = await propose({
      audience: "general",
      evidence: "hardWindow",
      goal,
      planId: plan.id,
    });

    const result = await decide(goal.id, offer?.changeId ?? "", "applied");

    expect(result).toMatchObject({
      change: {
        canUndo: false,
        effect: { audience: { after: "general", before: "practitioner" } },
        status: "applied",
      },
      status: "updated",
    });

    const [saved, owed, after] = await Promise.all([
      prisma.goal.findUniqueOrThrow({ where: { id: goal.id } }),
      listOwed(user.id),
      prisma.planItem.findMany({ orderBy: { id: "asc" }, where: { planId: plan.id } }),
    ]);

    expect(saved).toMatchObject({ audience: "practitioner", audienceChoice: "general" });

    expect(owed).toContainEqual({
      input: { audience: "general", goalId: goal.id },
      key: goal.id,
      kind: "rebuildGoalCurriculum",
    });

    expect(after.map((item) => [item.id, item.status])).toStrictEqual(
      items.map((item) => [item.id, item.id === finished?.id ? "done" : item.status]),
    );

    await expect(loadGoalRebuild(goal)).resolves.toBe("preparing");

    await prisma.followUp.updateMany({
      data: { failedAt: NOW },
      where: { key: goal.id, kind: "rebuildGoalCurriculum" },
    });

    await expect(loadGoalRebuild(goal)).resolves.toBe("failed");
  });

  it("writes nothing when the offer was already answered", async () => {
    const { goal, plan, user } = await setup({ audience: "practitioner" });

    const offer = await propose({
      audience: "general",
      evidence: "hardWindow",
      goal,
      planId: plan.id,
    });

    await decide(goal.id, offer?.changeId ?? "", "declined");

    await expect(decide(goal.id, offer?.changeId ?? "", "applied")).resolves.toStrictEqual({
      status: "conflict",
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(saved.audienceChoice).toBeNull();

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "rebuildGoalCurriculum" }),
    );
  });

  it("withdraws an offer whose reading of the learner's background no longer holds, instead of refusing it", async () => {
    const { goal, plan, user } = await setup();

    const offer = await propose({
      audience: "practitioner",
      evidence: "verdict:an-earlier-reading",
      goal,
      planId: plan.id,
    });

    await expect(decide(goal.id, offer?.changeId ?? "", "applied")).resolves.toMatchObject({
      change: { id: offer?.changeId, status: "replaced" },
      status: "updated",
    });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(saved.audienceChoice).toBeNull();

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "rebuildGoalCurriculum" }),
    );

    await expect(loadTodayPlanChange({ goal, now: NOW, timeZone: TIME_ZONE })).resolves.toBeNull();
  });

  it("the learner's own choice wins over a later verdict and replaces a waiting offer", async () => {
    const { goal, plan } = await setup();

    const waiting = await propose({
      audience: "practitioner",
      evidence: "verdict:a",
      goal,
      planId: plan.id,
    });

    const chosen = await changeOwnLevel({
      goalId: goal.id,
      input: { audience: "practitioner", timeZone: TIME_ZONE },
    });

    expect(chosen).toMatchObject({
      ownLevel: {
        audienceChange: {
          effect: { audience: { after: "practitioner", before: "general" } },
          source: "ownLevel",
          status: "applied",
        },
        direction: "same",
        level: "none",
      },
      status: "ready",
    });

    const replaced = await prisma.planChange.findUniqueOrThrow({
      where: { id: waiting?.changeId },
    });

    expect(replaced.status).toBe("replaced");

    await expect(
      propose({ audience: "general", evidence: "verdict:b", goal, planId: plan.id }),
    ).resolves.toBeNull();
  });

  it.each([
    { kind: "language", targetLanguage: "es" },
    { kind: "exam" },
    { details: { courseStart: { chapterId: null } }, kind: "learn" },
  ] as const)("hides and refuses an audience change for an unsupported goal (%j)", async (data) => {
    const { goal, user } = await setup();
    await prisma.goal.update({ data, where: { id: goal.id } });

    await expect(getGoal(goal.id)).resolves.toMatchObject({ goal: { audience: null } });

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { audience: "practitioner", timeZone: TIME_ZONE } }),
    ).resolves.toMatchObject({ status: "notFound" });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      audienceChoice: null,
    });

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "rebuildGoalCurriculum" }),
    );
  });

  it.each([true, false])(
    "reverting a pending switch keeps only the separately owed country work (%s)",
    async (changeCountry) => {
      const { goal, user } = await setup();
      const input = { timeZone: TIME_ZONE };

      await expect(getGoal(goal.id)).resolves.toMatchObject({
        goal: { audience: { built: "general", choice: null } },
      });

      await changeOwnLevel({ goalId: goal.id, input: { ...input, audience: "practitioner" } });

      if (changeCountry) {
        await updateGoal({ goalId: goal.id, input: { contentCountry: "PT" } });
      }

      await expect(listOwed(user.id)).resolves.toContainEqual(
        expect.objectContaining({
          input: {
            audience: "practitioner",
            goalId: goal.id,
            ...(changeCountry && { otherChanges: true }),
          },
          kind: "rebuildGoalCurriculum",
        }),
      );

      await changeOwnLevel({ goalId: goal.id, input: { ...input, audience: "general" } });

      const owed = await listOwed(user.id);
      const rebuilds = owed.filter(({ kind }) => kind === "rebuildGoalCurriculum");

      expect(rebuilds.map((task) => task.input)).toStrictEqual(
        changeCountry ? [{ goalId: goal.id }] : [],
      );
    },
  );

  it("choosing the audience the lessons are already written for only records the choice", async () => {
    const { goal, user } = await setup();

    const chosen = await changeOwnLevel({
      goalId: goal.id,
      input: { audience: "general", timeZone: TIME_ZONE },
    });

    expect(chosen).toMatchObject({ ownLevel: { audienceChange: null }, status: "ready" });

    const saved = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(saved.audienceChoice).toBe("general");

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "rebuildGoalCurriculum" }),
    );
  });

  it("never repeats an offer for the same evidence, whatever the answer was, until the evidence changes", async () => {
    const { goal, plan } = await setup();

    const first = await propose({
      audience: "practitioner",
      evidence: "verdict:a",
      goal,
      planId: plan.id,
    });

    await decide(goal.id, first?.changeId ?? "", "declined");

    await expect(
      propose({ audience: "practitioner", evidence: "verdict:a", goal, planId: plan.id }),
    ).resolves.toBeNull();

    await expect(
      propose({ audience: "practitioner", evidence: "verdict:b", goal, planId: plan.id }),
    ).resolves.toMatchObject({ changeId: expect.any(String) });
  });

  it("offers a newcomer's lessons after a hard first window on lessons for the field, once", async () => {
    const { goal, plan } = await setup({ audience: "practitioner" });

    await expect(
      offerFromWindow({ before: closedWindow("steady"), goal, planId: plan.id, result: "hard" }),
    ).resolves.toBeNull();

    const offer = await offerFromWindow({ goal, planId: plan.id, result: "hard" });

    expect(offer).toMatchObject({ changeId: expect.any(String) });

    const saved = await prisma.planChange.findUniqueOrThrow({ where: { id: offer?.changeId } });

    expect(saved).toMatchObject({ status: "proposed" });

    expect(saved.payload).toMatchObject({
      audienceDay: TODAY,
      audienceEvidence: "hardWindow",
      operations: [{ audience: "general", kind: "setAudience" }],
      source: "audience",
    });

    await decide(goal.id, offer?.changeId ?? "", "declined");

    await expect(offerFromWindow({ goal, planId: plan.id, result: "hard" })).resolves.toBeNull();
  });

  it("offers lessons for the field after go-deeper taps on two screens of a discipline goal", async () => {
    const { goal, plan, user } = await setup();

    const libraryStepId = await makeDeeperScreen();

    await Promise.all([
      askDeeper({ goalId: goal.id, libraryStepId, userId: user.id }),
      askDeeper({ goalId: goal.id, libraryStepId, userId: user.id }),
    ]);

    await expect(offerFromWindow({ goal, planId: plan.id, result: "easy" })).resolves.toBeNull();

    await askDeeper({ goalId: goal.id, userId: user.id });

    await expect(offerFromWindow({ goal, planId: plan.id, result: "steady" })).resolves.toBeNull();

    await expect(offerFromWindow({ goal, planId: plan.id, result: "easy" })).resolves.toMatchObject(
      { changeId: expect.any(String) },
    );
  });

  it("hides the audience choice and makes no offer on a non-discipline subject", async () => {
    const { goal, plan, user } = await setup({ subjectIsDiscipline: false });

    await expect(getGoal(goal.id)).resolves.toMatchObject({ goal: { audience: null } });

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { audience: "practitioner", timeZone: TIME_ZONE } }),
    ).resolves.toMatchObject({ status: "notFound" });

    await askDeeper({ goalId: goal.id, userId: user.id });
    await askDeeper({ goalId: goal.id, userId: user.id });

    await expect(offerFromWindow({ goal, planId: plan.id, result: "easy" })).resolves.toBeNull();
  });

  it("takes the day's one change card: a day with a living-plan change gets no offer", async () => {
    const { goal, plan } = await setup({ audience: "practitioner" });

    await prisma.planChange.create({
      data: {
        kind: "relearn",
        payload: { livingPlanDay: TODAY, source: "system" },
        planId: plan.id,
        reason: "A topic came back.",
        status: "applied",
      },
    });

    await expect(offerFromWindow({ goal, planId: plan.id, result: "hard" })).resolves.toBeNull();
  });

  it("shows the day's offer on Today in place of that day's living-plan change", async () => {
    const { goal, plan } = await setup({ audience: "practitioner" });
    const offer = await offerFromWindow({ goal, planId: plan.id, result: "hard" });

    await prisma.planChange.create({
      data: {
        kind: "relearn",
        payload: { livingPlanDay: TODAY, source: "system", versionAfter: 0 },
        planId: plan.id,
        reason: "A topic came back.",
        status: "applied",
      },
    });

    await expect(
      loadTodayPlanChange({ goal, now: NOW, timeZone: TIME_ZONE }),
    ).resolves.toMatchObject({ canApply: true, id: offer?.changeId, status: "proposed" });

    await decide(goal.id, offer?.changeId ?? "", "declined");

    await expect(loadTodayPlanChange({ goal, now: NOW, timeZone: TIME_ZONE })).resolves.toBeNull();
  });
});
