import { judgePractitionerAudience } from "@zoonk/ai/tasks/profile/practitioner-audience";
import { prisma } from "@zoonk/db";
import { goalFixture, planFixture, plannedSkills } from "@zoonk/testing/fixtures/goals";
import { memoryFactFixture } from "@zoonk/testing/fixtures/memory";
import { skillFixture } from "@zoonk/testing/fixtures/skills";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it, vi } from "vitest";
import { listOwed } from "../_test-utils/follow-ups";
import { mockSession } from "../_test-utils/mock-session";
import { getDailySpendBudgetMicros } from "../entitlements/limits";
import { updateMemoryFact } from "../memory/update-memory-fact";
import { updateMemorySettings } from "../memory/update-memory-settings";
import { changeOwnLevel } from "../plans/change-own-level";
import { decidePathChange } from "../plans/decide-plan-change";
import { answerProfileQuestion } from "../profile/questions/answer-profile-question";
import { PROFILE_QUESTIONS } from "../profile/questions/profile-question-contract";
import { skipProfileQuestions } from "../profile/questions/skip-profile-questions";
import { loadGoalCountryViews } from "./_utils/goal-country-views";
import {
  judgeGoalAudience,
  offerSavedGoalAudience,
  saveGoalAudienceVerdict,
} from "./goal-audience-judgment";
import { readGoalAudienceWait, startGoalAudienceBuild } from "./goal-audience-wait";

function result(practitioner: boolean): Awaited<ReturnType<typeof judgePractitionerAudience>> {
  return {
    data: { practitioner },
    provenance: {
      generatedAt: new Date().toISOString(),
      latencyMs: 1,
      model: "openai/gpt-6-luna",
      promptVersion: "test",
      provider: "test",
      requestedModel: "openai/gpt-6-luna",
      runId: crypto.randomUUID(),
      usage: {},
    },
    systemPrompt: "",
    usage: {} as never,
    userPrompt: "",
  };
}

function replyWithJob(job: string | null) {
  return answerProfileQuestion({
    input: { answer: { declined: false, job, status: "work" }, question: "work" },
    locale: "en",
  });
}

async function setupDoctorGoal(attrs: Partial<Parameters<typeof goalFixture>[0]> = {}) {
  const user = await userFixture();
  mockSession(user.id);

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

describe("waiting for audience evidence", () => {
  it("keeps an unmarked goal general through setup and later plan changes", async () => {
    const { goal, user } = await setupDoctorGoal({ subjectIsDiscipline: false });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("skipped");

    await replyWithJob("Family doctor");

    await expect(judgeGoalAudience({ goalId: goal.id })).resolves.toBeNull();
    await expect(startGoalAudienceBuild({ goalId: goal.id, timedOut: false })).resolves.toBeNull();

    const revealed = await prisma.goal.update({
      data: { planRevealedAt: new Date() },
      where: { id: goal.id },
    });

    const plan = await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills([await skillFixture()]) },
    });

    await offerSavedGoalAudience(goal.id);

    await expect(loadGoalCountryViews({ goals: [revealed] })).resolves.toMatchObject([
      { audience: null },
    ]);

    await expect(
      changeOwnLevel({ goalId: goal.id, input: { audience: "practitioner", timeZone: "UTC" } }),
    ).resolves.toStrictEqual({ status: "notFound" });

    await expect(prisma.planChange.count({ where: { planId: plan.id } })).resolves.toBe(0);

    await expect(listOwed(user.id)).resolves.not.toContainEqual(
      expect.objectContaining({ kind: "judgeGoalAudience" }),
    );

    expect(judgePractitionerAudience).not.toHaveBeenCalled();
  });

  it("joins the original deadline and waits until both relevant answers are settled", async () => {
    const { goal } = await setupDoctorGoal();

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("waiting");

    const first = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("waiting");

    await replyWithJob("Family doctor");

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("waiting");

    await expect(
      skipProfileQuestions({ goalId: goal.id, questions: ["studies"] }),
    ).resolves.toMatchObject({ status: "saved" });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("ready");

    const released = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(released.audienceWaitUntil).toStrictEqual(first.audienceWaitUntil);
    expect(released.audienceWaitReleasedAt).toBeInstanceOf(Date);
  });

  it.each([false, true])("skip-all releases every affected goal (forever: %s)", async (forever) => {
    const details = { answered: [], onboardingId: crypto.randomUUID() };
    const { goal, user } = await setupDoctorGoal({ details });

    const second = await goalFixture({
      details,
      planRevealedAt: null,
      subjectIsDiscipline: true,
      userId: user.id,
    });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("waiting");
    await expect(readGoalAudienceWait(second.id)).resolves.toBe("waiting");

    await skipProfileQuestions({ forever, goalId: goal.id, questions: [...PROFILE_QUESTIONS] });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("ready");
    await expect(readGoalAudienceWait(second.id)).resolves.toBe("ready");

    await expect(
      prisma.goal.count({ where: { audienceWaitReleasedAt: { not: null }, userId: user.id } }),
    ).resolves.toBe(2);

    expect(judgePractitionerAudience).not.toHaveBeenCalled();
  });

  it("releases eligible waits beyond the first page of goals", async () => {
    const details = { answered: [], onboardingId: crypto.randomUUID() };
    const { goal, user } = await setupDoctorGoal({ details });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("waiting");

    const { audienceWaitUntil } = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    await Promise.all(
      Array.from({ length: 50 }, () =>
        goalFixture({
          audienceWaitUntil,
          details,
          planRevealedAt: null,
          subjectIsDiscipline: true,
          userId: user.id,
        }),
      ),
    );

    await skipProfileQuestions({
      forever: true,
      goalId: goal.id,
      questions: [...PROFILE_QUESTIONS],
    });

    await expect(
      prisma.goal.count({ where: { audienceWaitReleasedAt: { not: null }, userId: user.id } }),
    ).resolves.toBe(51);
  });

  it("turning Memory off releases all the learner's waits and sends none of their background", async () => {
    const { goal, user } = await setupDoctorGoal();

    const second = await goalFixture({
      planRevealedAt: null,
      subjectIsDiscipline: true,
      userId: user.id,
    });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("waiting");
    await expect(readGoalAudienceWait(second.id)).resolves.toBe("waiting");

    await updateMemorySettings({ enabled: false });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("skipped");
    await expect(readGoalAudienceWait(second.id)).resolves.toBe("skipped");

    await expect(
      prisma.goal.count({ where: { audienceWaitReleasedAt: { not: null }, userId: user.id } }),
    ).resolves.toBe(2);

    await finishJudging(goal.id);

    expect(judgePractitionerAudience).not.toHaveBeenCalled();
  });

  it("builds general if the two answers arrived after the deadline", async () => {
    const { goal, user } = await setupDoctorGoal({ audienceWaitUntil: new Date(0) });
    await replyWithJob("Family doctor");
    await skipProfileQuestions({ goalId: goal.id, questions: ["studies"] });

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("timedOut");
    await expect(startGoalAudienceBuild({ goalId: goal.id, timedOut: true })).resolves.toBeNull();
    expect(judgePractitionerAudience).not.toHaveBeenCalled();

    await expect(
      prisma.followUp.count({
        where: { key: goal.id, kind: "judgeGoalAudience", userId: user.id },
      }),
    ).resolves.toBe(1);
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
    await expect(startGoalAudienceBuild({ goalId: goal.id, timedOut: false })).resolves.toBeNull();
  });

  it("uses the saved work answer without waiting and sends only recent non-sensitive background", async () => {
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

    await expect(readGoalAudienceWait(goal.id)).resolves.toBe("ready");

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

    await expect(startGoalAudienceBuild({ goalId: goal.id, timedOut: false })).resolves.toBe(
      "practitioner",
    );

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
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

    await expect(startGoalAudienceBuild({ goalId: goal.id, timedOut: false })).resolves.toBe(
      "practitioner",
    );

    await expect(
      prisma.usageRecord.count({ where: { kind: "assist", userId: user.id } }),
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

    try {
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

      await expect(startGoalAudienceBuild({ goalId: goal.id, timedOut: false })).resolves.toBe(
        "practitioner",
      );

      await expect(
        prisma.usageRecord.count({ where: { kind: "assist", userId: user.id } }),
      ).resolves.toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it("makes the offer on a later day without judging the same evidence again", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    const today = new Date("2026-10-20T16:00:00Z");
    const tomorrow = new Date("2026-10-21T03:00:00Z");
    vi.setSystemTime(today);

    try {
      const { goal, user } = await setupDoctorGoal({
        planRevealedAt: today,
        timezone: "America/Sao_Paulo",
      });

      const plan = await planFixture({
        goalId: goal.id,
        graph: { skills: plannedSkills([await skillFixture()]) },
      });

      await prisma.planChange.create({
        data: {
          kind: "edited",
          payload: { livingPlanDay: "2026-10-20", operations: [], source: "livingPlan" },
          planId: plan.id,
          reason: "A topic came back.",
          status: "applied",
        },
      });

      vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));
      await replyWithJob("Family doctor");
      await finishJudging(goal.id);

      await expect(prisma.planChange.count({ where: { planId: plan.id } })).resolves.toBe(1);

      await expect(listOwed(user.id)).resolves.toContainEqual({
        input: { goalId: goal.id, offerAt: tomorrow.toISOString() },
        key: `${goal.id}:offer:${tomorrow.toISOString()}`,
        kind: "judgeGoalAudience",
      });

      vi.setSystemTime(tomorrow);
      await offerSavedGoalAudience(goal.id);
      await offerSavedGoalAudience(goal.id);

      await expect(
        prisma.planChange.findMany({ where: { planId: plan.id, status: "proposed" } }),
      ).resolves.toMatchObject([{ payload: { audienceDay: "2026-10-21", source: "audience" } }]);

      expect(judgePractitionerAudience).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it("retires an inferred offer when the learner withdraws its only supporting fact", async () => {
    const { goal, user } = await setupDoctorGoal({ planRevealedAt: new Date() });

    const plan = await planFixture({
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

    const offer = await prisma.planChange.findFirstOrThrow({
      where: { planId: plan.id, status: "proposed" },
    });

    await updateMemoryFact({ factId: fact.id, input: { category: "context" } });

    await expect(
      decidePathChange({
        changeId: offer.id,
        decision: { quote: null, status: "applied", timeZone: "UTC" },
        goalId: goal.id,
      }),
    ).resolves.toMatchObject({ change: { status: "replaced" }, status: "updated" });

    await finishJudging(goal.id);
    await offerSavedGoalAudience(goal.id);

    await expect(
      prisma.planChange.findUniqueOrThrow({ where: { id: offer.id } }),
    ).resolves.toMatchObject({ status: "replaced" });

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      audienceEvidenceHash: null,
      audienceJudgedPractitioner: null,
    });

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
    const newer = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    slow.resolve(result(true));
    await original;

    expect(newer.audienceJudgedPractitioner).toBe(false);

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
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

    await prisma.goal.update({ data: { audienceChoice: "general" }, where: { id: goal.id } });

    if (verdict) {
      await saveGoalAudienceVerdict({ goalId: goal.id, verdict });
    }

    await expect(startGoalAudienceBuild({ goalId: goal.id, timedOut: false })).resolves.toBeNull();

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      audience: null,
      audienceChoice: "general",
      audienceJudgedPractitioner: null,
    });
  });

  it("offers a single change after reveal and never offers the same declined evidence again", async () => {
    const { goal } = await setupDoctorGoal({ planRevealedAt: new Date(), timezone: "UTC" });

    const plan = await planFixture({
      goalId: goal.id,
      graph: { skills: plannedSkills([await skillFixture()]) },
    });

    vi.mocked(judgePractitionerAudience).mockResolvedValue(result(true));
    await replyWithJob("Family doctor");
    await finishJudging(goal.id);

    const change = await prisma.planChange.findFirstOrThrow({
      where: { planId: plan.id, status: "proposed" },
    });

    const judged = await prisma.goal.findUniqueOrThrow({ where: { id: goal.id } });

    expect(change.payload).toMatchObject({
      audienceDay: expect.stringMatching(/^\d{4}-\d{2}-\d{2}$/u),
      audienceEvidence: expect.stringMatching(/^verdict:/u),
      operations: [{ audience: "practitioner", kind: "setAudience" }],
    });

    expect(JSON.stringify(change.payload)).not.toContain(judged.audienceEvidenceHash);

    await decidePathChange({
      changeId: change.id,
      decision: { status: "declined" },
      goalId: goal.id,
    });

    await finishJudging(goal.id);

    await expect(prisma.planChange.findMany({ where: { planId: plan.id } })).resolves.toMatchObject(
      [{ id: change.id, status: "declined" }],
    );

    await expect(prisma.goal.findUniqueOrThrow({ where: { id: goal.id } })).resolves.toMatchObject({
      audience: null,
      audienceJudgedPractitioner: true,
    });

    expect(judgePractitionerAudience).toHaveBeenCalledOnce();
  });
});
