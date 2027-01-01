import { randomUUID } from "node:crypto";
import { db, foundRow, tables } from "@zoonk/db";
import { certificateFixture } from "@zoonk/testing/fixtures/certificates";
import { feedbackFixture } from "@zoonk/testing/fixtures/feedback";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { attemptFixture, mistakeFixture } from "@zoonk/testing/fixtures/learner";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { libraryLessonFixture } from "@zoonk/testing/fixtures/library-lessons";
import { libraryStepFixture } from "@zoonk/testing/fixtures/library-steps";
import { memoryFactFixture, milestoneFixture } from "@zoonk/testing/fixtures/memory";
import { planChangeFixture } from "@zoonk/testing/fixtures/plan-changes";
import { brandFixture, followFixture } from "@zoonk/testing/fixtures/products";
import { userProgressFixture } from "@zoonk/testing/fixtures/progress";
import { studySessionFixture } from "@zoonk/testing/fixtures/study-sessions";
import { usageRecordsFixture } from "@zoonk/testing/fixtures/usage";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { exportCurrentUserData } from "./export-current-user-data";

async function buddyQuestionFixture({ goalId, userId }: { goalId: string; userId: string }) {
  const thread = foundRow(
    await db
      .insert(tables.lessonQuestionThreads)
      .values({ goalId, kind: "plan", userId })
      .returning(),
  );

  return db
    .insert(tables.lessonQuestions)
    .values({
      answer: "Start with the subjects that weigh most.",
      contextKind: "plan",
      contextSnapshot: {},
      model: "test/tutor-model",
      promptVersion: "test-tutor-prompt",
      question: "Where should I start?",
      requestFingerprint: randomUUID(),
      requestId: randomUUID(),
      runId: "test-tutor-run",
      status: "completed",
      threadId: thread.id,
    })
    .returning()
    .then(foundRow);
}

async function exampleLineFixture(userId: string) {
  const lesson = await libraryLessonFixture({ contentStatus: "completed" });
  const step = await libraryStepFixture({ lessonId: lesson.id });

  return db
    .insert(tables.stepExampleLines)
    .values({
      contextKey: "facts-hash",
      model: "test/example-model",
      promptVersion: "test",
      runId: randomUUID(),
      stepId: step.id,
      text: "At the pharmacy where you work, 25% off saves R$ 10.",
      userId,
    })
    .returning()
    .then(foundRow);
}

async function createLearnerWithData() {
  const user = await userFixture();
  const goal = await goalFixture({ title: "Pass ENEM", userId: user.id });
  const plan = await planFixture({ goalId: goal.id });

  await Promise.all([
    buddyQuestionFixture({ goalId: goal.id, userId: user.id }),
    exampleLineFixture(user.id),
    db
      .insert(tables.learnerCallScenarios)
      .values({
        goalId: goal.id,
        level: "A2",
        runId: "test-draft",
        scenarioId: randomUUID(),
        situation: "Buy a train ticket",
        userId: user.id,
      }),
    studySessionFixture({ goalId: goal.id, userId: user.id }),
    usageRecordsFixture({ costMicros: 1200, count: 1, userId: user.id }),
    learningProfileFixture({ buddyKind: "otto", memoryEnabled: true, userId: user.id }),
    planChangeFixture({ planId: plan.id, reason: "Added a lesson on fractions" }),
    userProgressFixture({ totalBrainPower: 1234n, userId: user.id }),
    learningEventFixture({ userId: user.id }),
    attemptFixture({ userId: user.id }),
    mistakeFixture({ userId: user.id }),
    milestoneFixture({ userId: user.id }),
    certificateFixture({ goalId: goal.id, userId: user.id }),
    memoryFactFixture({ statement: "Wants Law at a public university", userId: user.id }),
    feedbackFixture({ email: user.email, message: "Loving the new plan", userId: user.id }),
  ]);

  return { goal, user };
}

describe(exportCurrentUserData, () => {
  it("exports everything Zoonk keeps about the learner, without secrets", async () => {
    const { goal, user } = await createLearnerWithData();
    mockSession(user.id);

    const data = await exportCurrentUserData();

    expect(data).toMatchObject({
      account: { email: user.email, name: user.name },
      answers: { attempts: [expect.objectContaining({ userId: user.id })] },
      buddy: {
        conversations: [
          expect.objectContaining({
            goalId: goal.id,
            kind: "plan",
            questions: [
              expect.objectContaining({
                answer: "Start with the subjects that weigh most.",
                question: "Where should I start?",
              }),
            ],
          }),
        ],
        exampleLines: [
          expect.objectContaining({ text: "At the pharmacy where you work, 25% off saves R$ 10." }),
        ],
      },
      feedback: { messages: [expect.objectContaining({ message: "Loving the new plan" })] },
      goals: [
        {
          id: goal.id,
          plan: { changes: [expect.objectContaining({ reason: "Added a lesson on fractions" })] },
          title: "Pass ENEM",
        },
      ],
      language: {
        callScenarios: [
          expect.objectContaining({ goalId: goal.id, situation: "Buy a train ticket" }),
        ],
      },
      learnerModel: {
        certificates: [expect.objectContaining({ goalId: goal.id, userId: user.id })],
        milestones: [expect.objectContaining({ userId: user.id })],
        mistakes: [expect.objectContaining({ userId: user.id })],
      },
      memory: {
        enabled: true,
        facts: [expect.objectContaining({ statement: "Wants Law at a public university" })],
      },
      profile: { buddy: { kind: "otto" } },
      progress: {
        learningEvents: [expect.objectContaining({ userId: user.id })],
        totals: { totalBrainPower: 1234 },
      },
      study: { sessions: [expect.objectContaining({ goalId: goal.id })] },
      usage: [expect.objectContaining({ kind: "lessonStart" })],
    });

    expect(data?.buddy.conversations[0]?.questions[0]).not.toHaveProperty("model");
    expect(data?.buddy.exampleLines[0]).not.toHaveProperty("runId");
    expect(data?.language.callScenarios[0]).not.toHaveProperty("runId");
    expect(data?.usage[0]).not.toHaveProperty("costMicros");
    expect(() => JSON.stringify(data)).not.toThrow();
  });

  it("names each company the learner has a tie to, with what they agreed to and when", async () => {
    const [user, company] = await Promise.all([
      userFixture(),
      brandFixture({ name: "Harbor Kayaks" }),
    ]);

    const followedAt = new Date("2026-12-01T10:00:00.000Z");

    await Promise.all([
      db
        .insert(tables.brandPeople)
        .values({ followAgreedAt: followedAt, organizationId: company.id, userId: user.id }),
      followFixture({ followedAt, organizationId: company.id, userId: user.id }),
      db
        .insert(tables.brandFinishes)
        .values({
          finishedAt: followedAt,
          lessonId: randomUUID(),
          lessonTitle: "Pack a kayak",
          organizationId: company.id,
          userId: user.id,
        }),
    ]);

    mockSession(user.id);

    await expect(exportCurrentUserData()).resolves.toMatchObject({
      brandLessons: [
        {
          finishedAt: followedAt,
          lessonTitle: "Pack a kayak",
          organization: { name: "Harbor Kayaks" },
        },
      ],
      brands: [
        {
          consentedAt: null,
          followAgreedAt: followedAt,
          organization: { name: "Harbor Kayaks", slug: company.slug },
        },
      ],
      follows: [{ followedAt, organization: { name: "Harbor Kayaks" }, product: null }],
    });
  });

  it("never includes another learner's data", async () => {
    const [{ user: other }, reader] = await Promise.all([createLearnerWithData(), userFixture()]);
    mockSession(reader.id);

    const data = await exportCurrentUserData();

    expect(JSON.stringify(data)).not.toContain(other.id);

    expect(data).toMatchObject({
      account: { email: reader.email },
      buddy: { conversations: [], exampleLines: [] },
      goals: [],
      language: { callScenarios: [] },
      memory: { facts: [] },
      study: { sessions: [] },
      usage: [],
    });
  });
});
