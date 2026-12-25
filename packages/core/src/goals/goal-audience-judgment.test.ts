import { judgePractitionerAudience } from "@zoonk/ai/tasks/profile/practitioner-audience";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { taskResult } from "@zoonk/testing/task-result";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { getDailySpendBudgetMicros } from "../entitlements/limits";
import { undoMemoryChanges } from "../memory/undo-memory-changes";
import { updateMemoryFact } from "../memory/update-memory-fact";
import { updateMemorySettings } from "../memory/update-memory-settings";
import { changeOwnLevel } from "../plans/change-own-level";
import { answerProfileQuestion } from "../profile/questions/answer-profile-question";
import { skipProfileQuestions } from "../profile/questions/skip-profile-questions";
import { loadGoalCountryViews } from "./_utils/goal-country-views";
import { startGoalAudienceBuild } from "./goal-audience-build";
import { judgeGoalAudience, saveGoalAudienceVerdict } from "./goal-audience-judgment";

function result(practitioner: boolean): Awaited<ReturnType<typeof judgePractitionerAudience>> {
  return taskResult({ practitioner });
}

function replyWithJob(job: string | null) {
  return answerProfileQuestion({
    input: { answer: { declined: false, job, status: "work" }, question: "work" },
    locale: "en",
  });
}

async function setupDoctorGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}) {
  const user = await signInLearner();

  const goal = await goalFixture({
    planRevealedAt: null,
    prompt: "How do I interpret an aldosterone-renin ratio?",
    subjectIsDiscipline: true,
    title: "Interpreting the aldosterone-renin ratio",
    userId: user.id,
    ...attrs,
  });

  return { goal, user };
}

async function finishJudging(goalId: string) {
  const verdict = await judgeGoalAudience({ goalId });

  if (verdict) {
    await saveGoalAudienceVerdict({ goalId, verdict });
  }
}

describe("answers the build didn't wait for", () => {
  it("keeps an unmarked goal general through setup and later plan changes", async () => {
    const { goal, user } = await setupDoctorGoal({ subjectIsDiscipline: false });

    await replyWithJob("Family doctor");

    await expect(judgeGoalAudience({ goalId: goal.id })).resolves.toBeNull();
    await expect(startGoalAudienceBuild(goal.id)).resolves.toBeNull();

    const revealed = foundRow(
      await db
        .update(tables.goals)
        .set({ planRevealedAt: new Date() })
        .where(eq(tables.goals.id, goal.id))
        .returning(),
    );

    const plan = await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills([await skillFixture()]) },
    });

    await expect(loadGoalCountryViews({ goals: [revealed] })).resolves.toMatchObject([
      { audience: null },
    ]);

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { audience: "practitioner", timeZone: "UTC" } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(
      db.$count(tables.planChanges, eq(tables.planChanges.planId, plan.id)),
    ).resolves.toBe(0);

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "judgeGoalAudience" }),
    );

    expect(judgePractitionerAudience).not.toHaveBeenCalled();
  });

  it("judges a late work answer even when the learner leaves the studies question", async () => {
    const { goal, user } = await setupDoctorGoal();

    const listJudgments = async () => {
      const owed = await listOwed(user.id);
      return owed.filter(({ kind }) => kind === "judgeGoalAudience");
    };

    await expect(startGoalAudienceBuild(goal.id)).resolves.toBeNull();

    await skipProfileQuestions({ goalId: goal.id, questions: ["studies"] });

    await expect(listJudgments()).resolves.toStrictEqual([]);

    await replyWithJob("Family doctor");

    await expect(listJudgments()).resolves.toMatchObject([{ input: { goalId: goal.id } }]);
    expect(judgePractitionerAudience).not.toHaveBeenCalled();
  });

  it("owes a judgment to every goal whose build started, past the first page", async () => {
    const { user } = await setupDoctorGoal({ audienceBuildStartedAt: new Date() });

    await Promise.all(
      Array.from({ length: 50 }, () =>
        goalFixture({
          audienceBuildStartedAt: new Date(),
          planRevealedAt: null,
          subjectIsDiscipline: true,
          userId: user.id,
        }),
      ),
    );

    await replyWithJob("Family doctor");

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "judgeGoalAudience", userId: user.id }),
      ),
    ).resolves.toBe(51);
  });

  it("sends none of the learner's background once Memory is off", async () => {
    const { goal } = await setupDoctorGoal();
    await replyWithJob("Family doctor");
    await updateMemorySettings({ enabled: false });

    await finishJudging(goal.id);

    expect(judgePractitionerAudience).not.toHaveBeenCalled();
  });
});

describe("a fact about work the learner takes back", () => {
  it("is judged again once undone", async () => {
    const { user } = await setupDoctorGoal({ planRevealedAt: new Date() });
    const fact = await memoryFactFixture({ category: "background", userId: user.id });
    await db.delete(tables.followUps).where(eq(tables.followUps.userId, user.id));

    await undoMemoryChanges({ changes: [{ factId: fact.id, previousFactId: null }] });

    await expect(listOwed(user.id)).resolves.toContainEqual(
      expect.objectContaining({ kind: "judgeGoalAudience" }),
    );
  });
});

describe("judging the current evidence", () => {
  it("keeps a non-discipline goal general even when the learner supplies work evidence", async () => {
    const { goal, user } = await setupDoctorGoal({
      audienceBuildStartedAt: new Date(),
      planRevealedAt: new Date(),
      prompt: "Bake a sourdough loaf at home",
      subjectIsDiscipline: false,
      title: "Bake a sourdough loaf",
    });

    await replyWithJob("Baker");

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "judgeGoalAudience" }),
    );

    await expect(judgeGoalAudience({ goalId: goal.id })).resolves.toBeNull();
    expect(judgePractitionerAudience).not.toHaveBeenCalled();
  });

  it("can build the general plan without sending background after the AI budget runs out", async () => {
    const { goal, user } = await setupDoctorGoal();
    await replyWithJob("Family doctor");

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("free"),
      count: 1,
      kind: "upload",
      userId: user.id,
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));

    await expect(judgeGoalAudience({ goalId: goal.id })).resolves.toBeNull();
    expect(judgePractitionerAudience).not.toHaveBeenCalled();
    await expect(startGoalAudienceBuild(goal.id)).resolves.toBeNull();
  });

  it("uses the saved work answer and sends only recent non-sensitive background", async () => {
    const { goal, user } = await setupDoctorGoal();
    await replyWithJob("Family doctor");

    await Promise.all(
      Array.from({ length: 8 }, (_, index) =>
        memoryFactFixture({
          category: "background",
          createdAt: new Date(2026, 0, index + 1),
          statement: `Background ${index}`,
          userId: user.id,
        }),
      ),
    );

    await memoryFactFixture({
      category: "background",
      sensitive: true,
      statement: "Sensitive separate memory",
      userId: user.id,
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));

    await Promise.all([finishJudging(goal.id), finishJudging(goal.id)]);

    expect(judgePractitionerAudience).toHaveBeenCalledExactlyOnceWith({
      analytics: { contentScope: "personal", distinctId: user.id, goalId: goal.id },
      background: [
        "Background 7",
        "Background 6",
        "Background 5",
        "Background 4",
        "Background 3",
        "Background 2",
      ],
      goal: `${goal.title}\n${goal.prompt}`,
      job: "Family doctor",
      studies: [],
      workStatus: "work",
    });

    await expect(startGoalAudienceBuild(goal.id)).resolves.toBe("practitioner");

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      audience: "practitioner",
      audienceEvidenceHash: expect.stringMatching(/^[a-f0-9]{64}$/u),
    });
  });

  it("admits a judge retry and a lost workflow response under one usage claim", async () => {
    const { goal, user } = await setupDoctorGoal();

    await memoryFactFixture({
      category: "background",
      statement: "Works as a family doctor",
      userId: user.id,
    });

    vi.mocked(judgePractitionerAudience)
      .mockRejectedValueOnce(new Error("gateway timeout"))
      .mockResolvedValue(result(true));

    const input = { goalId: goal.id, runId: "same-workflow-step" };

    await expect(judgeGoalAudience(input)).rejects.toThrow("gateway timeout");
    await expect(judgeGoalAudience(input)).resolves.toMatchObject({ practitioner: true });
    await expect(judgeGoalAudience({ goalId: goal.id })).resolves.toBeNull();

    const verdict = await judgeGoalAudience(input);

    if (!verdict) {
      throw new Error("The retried workflow step must return a verdict");
    }

    await saveGoalAudienceVerdict({ goalId: goal.id, verdict });

    await expect(judgeGoalAudience(input)).resolves.toBeNull();

    await expect(startGoalAudienceBuild(goal.id)).resolves.toBe("practitioner");

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(1);

    expect(judgePractitionerAudience).toHaveBeenCalledTimes(3);
  });

  it("checks the current budget before a fresh judgment of previously seen evidence", async () => {
    const { goal, user } = await setupDoctorGoal();
    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));

    await replyWithJob("Family doctor");
    await finishJudging(goal.id);
    await replyWithJob("Accountant");
    await finishJudging(goal.id);

    await usageRecordsFixture({
      costMicros: getDailySpendBudgetMicros("free"),
      count: 1,
      kind: "upload",
      userId: user.id,
    });

    await replyWithJob("Family doctor");

    await expect(judgeGoalAudience({ goalId: goal.id })).resolves.toBeNull();
    expect(judgePractitionerAudience).toHaveBeenCalledTimes(2);
  });

  it("recovers an expired claim from a stopped workflow without charging again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });

    const { goal, user } = await setupDoctorGoal();

    await memoryFactFixture({
      category: "background",
      statement: "Works as a family doctor",
      userId: user.id,
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));

    const abandoned = await judgeGoalAudience({ goalId: goal.id });

    expect(abandoned).not.toBeNull();

    vi.setSystemTime(Date.now() + 20 * 60_000);
    await finishJudging(goal.id);

    await expect(startGoalAudienceBuild(goal.id)).resolves.toBe("practitioner");

    await expect(
      db.$count(tables.usageRecords, matching.usageRecords({ kind: "assist", userId: user.id })),
    ).resolves.toBe(1);
  });

  it("clears the verdict when the learner withdraws its only supporting fact", async () => {
    const { goal, user } = await setupDoctorGoal({ planRevealedAt: new Date() });

    await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills([await skillFixture()]) },
    });

    const fact = await memoryFactFixture({
      category: "background",
      statement: "Works as a family doctor",
      userId: user.id,
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));
    await finishJudging(goal.id);

    await updateMemoryFact({ factId: fact.id, input: { category: "context" } });
    await finishJudging(goal.id);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ audienceEvidenceHash: null, audienceJudgedPractitioner: null });

    expect(judgePractitionerAudience).toHaveBeenCalledOnce();
  });

  it("keeps the newest verdict even when an older call finishes last", async () => {
    const { goal } = await setupDoctorGoal();
    await replyWithJob("Family doctor");
    const started = Promise.withResolvers<null>();
    const slow = Promise.withResolvers<ReturnType<typeof result>>();

    vi.mocked(judgePractitionerAudience)
      .mockImplementationOnce(() => {
        started.resolve(null);
        return slow.promise;
      })
      .mockResolvedValueOnce(result(false));

    const original = finishJudging(goal.id);
    await started.promise;
    await replyWithJob("Accountant");
    await finishJudging(goal.id);
    const newer = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    slow.resolve(result(true));
    await original;

    expect(newer.audienceJudgedPractitioner).toBe(false);

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      audienceEvidenceHash: newer.audienceEvidenceHash,
      audienceJudgedPractitioner: false,
    });
  });

  it("keeps an explicit general choice even when the positive verdict is already in flight", async () => {
    const { goal } = await setupDoctorGoal();
    await replyWithJob("Family doctor");
    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));
    const verdict = await judgeGoalAudience({ goalId: goal.id });

    expect(verdict).not.toBeNull();

    await db
      .update(tables.goals)
      .set({ audienceChoice: "general" })
      .where(eq(tables.goals.id, goal.id));

    if (verdict) {
      await saveGoalAudienceVerdict({ goalId: goal.id, verdict });
    }

    await expect(startGoalAudienceBuild(goal.id)).resolves.toBeNull();

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({
      audience: null,
      audienceChoice: "general",
      audienceJudgedPractitioner: null,
    });
  });

  it("records a verdict after reveal without changing the plan the learner has seen", async () => {
    const { goal, user } = await setupDoctorGoal({ planRevealedAt: new Date(), timezone: "UTC" });

    const plan = await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills([await skillFixture()]) },
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));
    await replyWithJob("Family doctor");
    await finishJudging(goal.id);

    await expect(
      db.$count(tables.planChanges, eq(tables.planChanges.planId, plan.id)),
    ).resolves.toBe(0);

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "rebuildGoalCurriculum" }),
    );

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ audience: null, audienceJudgedPractitioner: true });
  });
});
