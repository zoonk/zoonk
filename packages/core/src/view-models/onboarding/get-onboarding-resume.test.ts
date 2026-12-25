import { db, eq, foundRow, tables } from "@zoonk/db";
import { builtPlanFixture } from "@zoonk/testing/fixtures/built-plan";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { describe, expect, it } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { signInLearner } from "../../_test-utils/sign-in-learner";
import { markPlanRevealed } from "../../goals/mark-plan-revealed";
import { getOnboardingResume } from "./get-onboarding-resume";

const FINISHED_DETAILS = {
  answered: ["targetDate", "schedule", "age", "memory", "buddy"],
  level: "none",
  purpose: "overview",
};

const past = () => new Date(Date.now() - 60_000);

describe(getOnboardingResume, () => {
  it("needs a session", async () => {
    mockSession(null);

    await expect(getOnboardingResume()).resolves.toStrictEqual({ status: "unauthorized" });
  });

  it.each(["understanding", "understood"] as const)(
    "continues a typed goal that's %s and not confirmed yet",
    async (status) => {
      const user = await signInLearner({ guest: true });

      const draft = await onboardingDraftFixture({
        prompt: "pass the SAT",
        status,
        userId: user.id,
      });

      await expect(getOnboardingResume()).resolves.toStrictEqual({
        resume: { draftId: draft.id, kind: "draft", prompt: "pass the SAT" },
        status: "ready",
      });
    },
  );

  it("doesn't bring back a declined goal", async () => {
    const user = await signInLearner({ guest: true });

    await onboardingDraftFixture({ understanding: { status: "unsafe" }, userId: user.id });

    await expect(getOnboardingResume()).resolves.toStrictEqual({ resume: null, status: "ready" });
  });

  it("continues a confirmed goal's onboarding, not the draft it came from", async () => {
    const user = await signInLearner({ guest: true });
    const draft = await onboardingDraftFixture({ userId: user.id });

    const goal = await goalFixture({
      details: { onboardingId: draft.id },
      planRevealedAt: null,
      title: "Understand quantum physics",
      userId: user.id,
    });

    await expect(getOnboardingResume()).resolves.toStrictEqual({
      resume: { goalId: goal.id, kind: "goal", title: "Understand quantum physics" },
      status: "ready",
    });
  });

  it("sends a learner who saw their plan to their day, whatever setup questions they left", async () => {
    const user = await signInLearner({ guest: true });
    await goalFixture({ details: {}, userId: user.id });

    await expect(getOnboardingResume()).resolves.toStrictEqual({
      resume: { kind: "today" },
      status: "ready",
    });
  });

  it("brings back a plan the learner hasn't seen until they press its action, and only theirs", async () => {
    const user = await signInLearner({ guest: true });

    const goal = await goalFixture({
      details: FINISHED_DETAILS,
      planRevealedAt: null,
      userId: user.id,
    });

    await builtPlanFixture({ goalId: goal.id });

    await expect(getOnboardingResume()).resolves.toStrictEqual({
      resume: { goalId: goal.id, kind: "goal", title: goal.title },
      status: "ready",
    });

    await signInLearner({ guest: true });

    await expect(markPlanRevealed(goal.id)).resolves.toStrictEqual({ status: "notFound" });

    mockGuestSession(user.id);

    await expect(markPlanRevealed(goal.id)).resolves.toStrictEqual({
      onboardingMissions: null,
      status: "ready",
    });

    const seen = foundRow(await db.query.goals.findFirst({ where: { id: goal.id } }));

    await expect(getOnboardingResume()).resolves.toStrictEqual({
      resume: { kind: "today" },
      status: "ready",
    });

    await expect(markPlanRevealed(goal.id)).resolves.toStrictEqual({
      onboardingMissions: null,
      status: "ready",
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ planRevealedAt: seen.planRevealedAt });
  });

  it("leaves a draft set aside for a newer goal, and continues one typed after it", async () => {
    const user = await signInLearner({ guest: true });
    await onboardingDraftFixture({ createdAt: past(), userId: user.id });

    const goal = await goalFixture({ details: FINISHED_DETAILS, userId: user.id });

    await expect(getOnboardingResume()).resolves.toStrictEqual({
      resume: { kind: "today" },
      status: "ready",
    });

    await db.update(tables.goals).set({ createdAt: past() }).where(eq(tables.goals.id, goal.id));
    const newer = await onboardingDraftFixture({ prompt: "learn Spanish", userId: user.id });

    await expect(getOnboardingResume()).resolves.toStrictEqual({
      resume: { draftId: newer.id, kind: "draft", prompt: "learn Spanish" },
      status: "ready",
    });
  });

  it("continues the draft a changed answer made, even when the one it replaced finishes reading later", async () => {
    const user = await signInLearner({ guest: true });

    const replaced = await onboardingDraftFixture({
      createdAt: past(),
      status: "understanding",
      userId: user.id,
    });

    const current = await onboardingDraftFixture({ prompt: "pass the SAT", userId: user.id });

    await db
      .update(tables.onboardingDrafts)
      .set({
        status: "understood",
        understanding: current.understanding ?? {},
        updatedAt: new Date(Date.now() + 1000),
      })
      .where(eq(tables.onboardingDrafts.id, replaced.id));

    await expect(getOnboardingResume()).resolves.toStrictEqual({
      resume: { draftId: current.id, kind: "draft", prompt: "pass the SAT" },
      status: "ready",
    });
  });

  it("doesn't bring back a draft whose goals were archived when the learner started over", async () => {
    const user = await signInLearner({ guest: true });
    const draft = await onboardingDraftFixture({ userId: user.id });

    await goalFixture({ details: { onboardingId: draft.id }, status: "archived", userId: user.id });

    await expect(getOnboardingResume()).resolves.toStrictEqual({ resume: null, status: "ready" });
  });
});
