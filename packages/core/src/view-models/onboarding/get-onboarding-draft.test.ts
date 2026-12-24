import { randomUUID } from "node:crypto";
import { and, countRows, found, prisma } from "@zoonk/db";
import { goalFixture } from "@zoonk/testing/fixtures/goals";
import { onboardingDraftFixture } from "@zoonk/testing/fixtures/onboarding-drafts";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { countDatabaseStatements } from "@zoonk/testing/statement-counter";
import { describe, expect, it } from "vitest";
import { mockGuestSession, mockSession } from "../../_test-utils/mock-session";
import { openingCourseFixture } from "../../goals/_test-utils/opening-course";
import { getTargetDateBounds } from "../../plans/target-date-bounds";
import { getLearnerToday } from "./_utils/understanding-view";
import { getOnboardingDraft } from "./get-onboarding-draft";
import { releaseConfirmedSetup } from "./revise-onboarding-draft";

function examGoal({ targetDate, title }: { targetDate: string; title: string }) {
  return {
    draft: {
      details: { purpose: "overview" },
      kind: "exam",
      language: "en",
      prompt: title,
      targetDate,
      title,
    },
    examDates: [],
    subjectIsDiscipline: false,
  };
}

function subjectCard(subject: string) {
  return {
    goals: [
      {
        breadth: "field",
        draft: {
          details: { subject },
          kind: "learn",
          language: "en",
          prompt: subject,
          title: subject,
        },
        examDates: [],
      },
    ],
    status: "goals",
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

    await prisma.orm.public.Subscription.create({
      plan: "plus",
      provider: "zoonk",
      referenceId: user.id,
      status: "active",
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

  it("guides a first goal: a written lesson 1 or its wait, the questions to personalize, or nothing for several goals", async () => {
    const user = await userFixture();
    mockSession(user.id);

    const { chapters, course } = await openingCourseFixture({ title: `Comets ${randomUUID()}` });

    const read = async (attrs: { sourceIds?: string[]; understanding: object }) => {
      const draft = await onboardingDraftFixture({ userId: user.id, ...attrs });
      const counts = await countDatabaseStatements(() => getOnboardingDraft({ draftId: draft.id }));

      expect(counts.writes).toBe(0);

      return counts.result.status === "ready" ? counts.result.draft : null;
    };

    const written = await read({ understanding: subjectCard(course.title) });

    expect(written).toMatchObject({
      guide: {
        firstGoal: true,
        lesson: { preparationMinutes: null, state: "ready" },
        steps: [
          { key: "goal", state: "done" },
          { key: "personalize", state: "current" },
          { key: "lesson", state: "todo" },
          { key: "plan", state: "todo" },
        ],
        testMinutes: null,
      },
      opening: { lessonId: chapters[0]?.lessons[0]?.id, minutes: 4 },
    });

    expect(written?.guide?.planQuestions).toBe(1);

    await expect(
      read({ understanding: subjectCard(`Unknown ${randomUUID()}`) }),
    ).resolves.toMatchObject({
      guide: { lesson: { preparationMinutes: 2, state: "writing", title: null } },
      opening: null,
    });

    const { goals } = subjectCard(course.title);

    await expect(
      read({ understanding: { goals: [...goals, ...goals], status: "goals" } }),
    ).resolves.toMatchObject({ guide: null, opening: null });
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
          examGoal({ targetDate: today, title: "Learn chess" }),
          examGoal({ targetDate: tomorrow, title: "Learn Go" }),
          examGoal({ targetDate: max, title: "Learn bridge" }),
          examGoal({ targetDate: pastMax, title: "Learn poker" }),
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

describe(releaseConfirmedSetup, () => {
  it("keeps the original setup when a guest cannot start another goal", async () => {
    const user = await userFixture();
    mockGuestSession(user.id);
    const { id: draftId } = await onboardingDraftFixture({ userId: user.id });

    const goal = await goalFixture({
      details: { onboardingId: draftId },
      planRevealedAt: null,
      userId: user.id,
    });

    await usageRecordsFixture({ count: 1, createdAt: new Date(), kind: "goal", userId: user.id });

    await expect(releaseConfirmedSetup({ draftId, goalIds: [goal.id] })).resolves.toMatchObject({
      limit: { resource: "goal", tier: "guest" },
      status: "limitReached",
    });

    await expect(getOnboardingDraft({ draftId })).resolves.toMatchObject({
      draft: { goalId: goal.id },
    });
  });

  it("sets aside exactly the goals confirmed together, only while all are still in setup", async () => {
    const user = await userFixture();
    mockSession(user.id);
    const { id: draftId } = await onboardingDraftFixture({ userId: user.id });
    const input = { details: { onboardingId: draftId }, planRevealedAt: null, userId: user.id };
    const first = await goalFixture(input);
    const second = await goalFixture(input);
    const goalIds = [first.id, second.id];

    const active = () =>
      countRows(
        prisma.orm.public.Goal.where((row) => and(row.id.in(goalIds), row.status.eq("active"))),
      );

    await expect(releaseConfirmedSetup({ draftId, goalIds: [first.id] })).resolves.toMatchObject({
      status: "conflict",
    });

    await found(
      prisma.orm.public.Goal.where({ id: second.id }).updateAll({ planRevealedAt: new Date() }),
    );

    await expect(releaseConfirmedSetup({ draftId, goalIds })).resolves.toMatchObject({
      status: "conflict",
    });

    await expect(active()).resolves.toBe(2);

    await found(
      prisma.orm.public.Goal.where({ id: second.id }).updateAll({ planRevealedAt: null }),
    );

    await expect(releaseConfirmedSetup({ draftId, goalIds })).resolves.toMatchObject({
      status: "allowed",
    });

    await expect(active()).resolves.toBe(0);

    const released = await prisma.orm.public.OnboardingDraft.where({ id: draftId }).firstOrThrow();

    await expect(releaseConfirmedSetup({ draftId, goalIds })).resolves.toMatchObject({
      status: "allowed",
    });

    await expect(
      prisma.orm.public.OnboardingDraft.where({ id: draftId }).first(),
    ).resolves.toStrictEqual(released);

    await expect(getOnboardingDraft({ draftId })).resolves.toMatchObject({
      draft: { goalId: null, understanding: { status: "goals" } },
    });

    await expect(releaseConfirmedSetup({ draftId, goalIds: [first.id] })).resolves.toMatchObject({
      status: "conflict",
    });

    const replacement = await goalFixture(input);

    await expect(releaseConfirmedSetup({ draftId, goalIds })).resolves.toMatchObject({
      status: "conflict",
    });

    await expect(getOnboardingDraft({ draftId })).resolves.toMatchObject({
      draft: { goalId: replacement.id },
    });
  });
});
