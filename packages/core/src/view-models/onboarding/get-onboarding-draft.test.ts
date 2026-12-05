import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { getTargetDateBounds } from "../../plans/target-date-range";
import { getLearnerToday } from "./_utils/understanding-view";
import { getOnboardingDraft } from "./get-onboarding-draft";

function learnGoal({ targetDate, title }: { targetDate: string; title: string }) {
  return {
    draft: {
      details: { purpose: "overview" },
      kind: "learn",
      language: "en",
      prompt: title,
      targetDate,
      title,
    },
    examDates: [],
  };
}

async function readActiveGoalsLeft(draftId: string) {
  const result = await getOnboardingDraft({ draftId });
  return result.status === "ready" ? result.draft.activeGoalsLeft : undefined;
}

describe(getOnboardingDraft, () => {
  it("needs a session", async () => {
    mockSession(null);

    await expect(getOnboardingDraft({ draftId: randomUUID() })).resolves.toStrictEqual({
      status: "unauthorized",
    });
  });

  it("shows a draft being read with the run to follow", async () => {
    const user = await userFixture();
    mockGuestSession(user.id);

    const draft = await onboardingDraftFixture({
      prompt: "pass the bar exam",
      runId: "understanding-run",
      status: "understanding",
      userId: user.id,
    });

    await expect(getOnboardingDraft({ draftId: draft.id })).resolves.toStrictEqual({
      draft: {
        activeGoalsLeft: 1,
        generationId: "understanding-run",
        goalId: null,
        id: draft.id,
        materialIntent: null,
        materialMissing: false,
        prompt: "pass the bar exam",
        sources: [],
        status: "understanding",
        timeZone: "UTC",
        understanding: null,
      },
      status: "ready",
    });
  });

  it("says how many more goals a free learner's plan follows now, counting only goals they follow", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const draft = await onboardingDraftFixture({ userId: user.id });

    await Promise.all([
      goalFixture({ status: "paused", userId: user.id }),
      goalFixture({ status: "archived", userId: user.id }),
      goalFixture({ kind: "explain", status: "active", userId: user.id }),
    ]);

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBe(3);

    await goalFixture({ status: "active", userId: user.id });

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBe(2);

    await goalFixture({ status: "active", userId: user.id });

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBe(1);

    await goalFixture({ status: "active", userId: user.id });

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBe(0);

    await goalFixture({ status: "active", userId: user.id });

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBe(0);

    await prisma.subscription.create({
      data: { plan: "plus", provider: "zoonk", referenceId: user.id, status: "active" },
    });

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBeNull();
  });

  it("leaves a guest one goal until they follow it", async () => {
    const user = await userFixture();
    mockGuestSession(user.id);
    const draft = await onboardingDraftFixture({ userId: user.id });

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBe(1);

    await goalFixture({ status: "active", userId: user.id });

    await expect(readActiveGoalsLeft(draft.id)).resolves.toBe(0);
  });

  it("shows the card once understood, and the goal confirmed from it", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const draft = await onboardingDraftFixture({ userId: user.id });

    const [archived, goal] = await Promise.all([
      goalFixture({ details: { onboardingId: draft.id }, status: "archived", userId: user.id }),
      goalFixture({ details: { onboardingId: draft.id }, userId: user.id }),
      goalFixture({ details: { onboardingId: randomUUID() }, userId: user.id }),
    ]);

    const result = await getOnboardingDraft({ draftId: draft.id });
    const understanding = result.status === "ready" ? result.draft.understanding : null;

    expect(result.status === "ready" && result.draft.goalId).toBe(goal.id);
    expect(result.status === "ready" && result.draft.goalId).not.toBe(archived.id);
    expect(understanding?.status).toBe("goals");
  });

  it("shows a card date a new goal can't have as no date", async () => {
    const timeZone = "Pacific/Kiritimati";
    const user = await userFixture();
    mockSession(user.id);

    const today = getLearnerToday(timeZone);
    const { max, min: tomorrow } = getTargetDateBounds(today);
    const pastMax = getTargetDateBounds(tomorrow).max;

    const draft = await onboardingDraftFixture({
      timeZone,
      understanding: {
        goals: [
          learnGoal({ targetDate: today, title: "Learn chess" }),
          learnGoal({ targetDate: tomorrow, title: "Learn Go" }),
          learnGoal({ targetDate: max, title: "Learn bridge" }),
          learnGoal({ targetDate: pastMax, title: "Learn poker" }),
        ],
        schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null },
        status: "goals",
      },
      userId: user.id,
    });

    const result = await getOnboardingDraft({ draftId: draft.id });
    const understanding = result.status === "ready" ? result.draft.understanding : null;
    const goals = understanding?.status === "goals" ? understanding.goals : [];

    expect(goals.map((goal) => goal.draft.targetDate)).toStrictEqual([
      undefined,
      tomorrow,
      max,
      undefined,
    ]);
  });

  it("shows the exam country the learner said", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const title = "Pass the G1 knowledge test";

    const draft = await onboardingDraftFixture({
      understanding: {
        goals: [
          {
            contentCountry: {
              code: "CA",
              editable: false,
              kind: "exam",
              lessonVariety: null,
              name: "Canada",
              rebuild: "none",
              source: "said",
            },
            countryDependent: true,
            draft: { contentCountry: "CA", kind: "exam", language: "en", prompt: title, title },
            examDates: [],
          },
        ],
        schedule: { dailyMinutes: 15, studyDays: null, studyTime: null, studyTimeNote: null },
        status: "goals",
      },
      userId: user.id,
    });

    const result = await getOnboardingDraft({ draftId: draft.id });
    const understanding = result.status === "ready" ? result.draft.understanding : null;
    const goals = understanding?.status === "goals" ? understanding.goals : [];

    expect(goals[0]?.contentCountry).toMatchObject({
      code: "CA",
      editable: false,
      kind: "exam",
      source: "said",
    });
  });

  it("reads another learner's draft, or a malformed id, as missing", async () => {
    const [owner, other] = await Promise.all([userFixture(), userFixture()]);
    const draft = await onboardingDraftFixture({ userId: owner.id });
    mockSession(other.id);

    await expect(getOnboardingDraft({ draftId: draft.id })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(getOnboardingDraft({ draftId: "not-a-draft" })).resolves.toStrictEqual({
      status: "notFound",
    });
  });

  it("reads again a card this version can't read, like a failed one", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const draft = await onboardingDraftFixture({
      understanding: { goals: [], status: "goals" },
      userId: user.id,
    });

    const result = await getOnboardingDraft({ draftId: draft.id });

    expect(result.status === "ready" && result.draft).toMatchObject({
      status: "failed",
      understanding: null,
    });
  });
});
