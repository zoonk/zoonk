import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { builtPlanFixture } from "@zoonk/testing/fixtures/built-plan";
import { goalFixture, planFixture } from "@zoonk/testing/fixtures/goals";
import { learningEventFixture } from "@zoonk/testing/fixtures/learning-events";
import { learningProfileFixture } from "@zoonk/testing/fixtures/learning-profiles";
import { planChangeFixture } from "@zoonk/testing/fixtures/plan-changes";
import { brandFixture } from "@zoonk/testing/fixtures/products";
import { examBlueprintFixture } from "@zoonk/testing/fixtures/sources";
import {
  studySessionBlockFixture,
  studySessionFixture,
} from "@zoonk/testing/fixtures/study-sessions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { describe, expect, it } from "vitest";
import { mockSession } from "../_test-utils/mock-session";
import { signInLearner } from "../_test-utils/sign-in-learner";
import { createPathGoals } from "../goals/create-goals";
import { markPlanRevealed } from "../goals/mark-plan-revealed";
import { blueprintStructure } from "../library/exams/_test-utils/exam-structure";
import { answerPathOnboardingQuestion } from "../view-models/onboarding/answer-onboarding-question";
import { type OnboardingAnswerInput } from "../view-models/onboarding/onboarding-contract";
import { ONBOARDING_STEP_KEYS, type OnboardingStepKey, isOnboardingMissionKey } from "./catalog";
import { getOnboardingMissions } from "./get-onboarding-missions";
import { loadOnboardingMissionsView } from "./onboarding-missions-view";
import {
  settleLearnerOnboardingMissions,
  settleOnboardingMissions,
} from "./settle-onboarding-missions";
import { restoreOnboardingMissionSkip, skipOnboardingMissions } from "./skip-onboarding-missions";

async function enrolledLearner(record: { done?: string[]; skipped?: string[] } = {}) {
  const user = await userFixture();
  await db.insert(tables.onboardingMissions).values({ ...record, userId: user.id });
  mockSession(user.id);
  return user;
}

async function readRecord(userId: string) {
  return db.query.onboardingMissions.findFirst({ where: { userId } });
}

async function createGoal(title: string) {
  const result = await createPathGoals({
    goals: [{ kind: "learn", language: "en", prompt: title, title }],
    timeZone: "UTC",
  });

  if (result.status !== "created") {
    throw new Error(result.status);
  }
}

/** One record each step's write leaves, written as plainly as the fact reads it. */
const STEP_FACTS: [OnboardingStepKey, (userId: string) => Promise<unknown>][] = [
  ["plan", (userId) => goalFixture({ userId })],
  ["courseGoal", (userId) => goalFixture({ planRevealedAt: null, userId })],
  ["languageGoal", (userId) => goalFixture({ kind: "language", planRevealedAt: null, userId })],
  ["examGoal", (userId) => goalFixture({ kind: "exam", planRevealedAt: null, userId })],
  ["explain", (userId) => goalFixture({ kind: "explain", status: "completed", userId })],
  [
    "personalize",
    (userId) =>
      goalFixture({
        details: { answered: ["level"], level: "basic" },
        planRevealedAt: null,
        userId,
      }),
  ],
  [
    "askBuddy",
    (userId) =>
      db
        .insert(tables.tutorQuestionActivities)
        .values({ askedAt: new Date(), questionId: randomUUID(), userId })
        .returning()
        .then(foundRow),
  ],
  [
    "saveLesson",
    (userId) =>
      db
        .insert(tables.savedLessons)
        .values({ goalId: randomUUID(), lessonId: randomUUID(), title: "Saved", userId })
        .returning()
        .then(foundRow),
  ],
  [
    "mistakes",
    (userId) =>
      db
        .insert(tables.mistakePracticeRounds)
        .values({
          endedAt: new Date(),
          id: randomUUID(),
          localDate: new Date("2026-01-01"),
          mistakeIds: [],
          scope: "all",
          steps: [{ answered: true }],
          userId,
        })
        .returning()
        .then(foundRow),
  ],
  [
    "challenge",
    (userId) =>
      learningEventFixture({ endedAt: new Date(), kind: "checkpoint", lessonKind: "boss", userId }),
  ],
  [
    "pronunciation",
    (userId) =>
      learningEventFixture({
        endedAt: new Date(),
        kind: "review",
        lessonKind: "pronunciationReview",
        userId,
      }),
  ],
  ["mock", (userId) => learningEventFixture({ endedAt: new Date(), kind: "mock", userId })],
];

describe("onboarding missions", () => {
  it("start with the first study goal, which checks its steps, and never for an account that had one", async () => {
    const newcomer = await signInLearner();
    await createGoal("Byzantine history");

    await expect(readRecord(newcomer.id)).resolves.toMatchObject({
      done: expect.arrayContaining(["goal", "courseGoal"]),
      resolvedAt: null,
    });

    const established = await userFixture();
    await goalFixture({ status: "archived", userId: established.id });
    mockSession(established.id);
    await createGoal("Roman history");

    await expect(readRecord(established.id)).resolves.toBeUndefined();

    await expect(getOnboardingMissions()).resolves.toStrictEqual({
      onboardingMissions: null,
      status: "ready",
    });
  });

  it.each(STEP_FACTS)("checks %s from the record its write leaves", async (step, writeFact) => {
    const user = await enrolledLearner();
    await writeFact(user.id);
    await settleLearnerOnboardingMissions({ userId: user.id });

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.arrayContaining([step]),
    });
  });

  it("counts only an About-you answer the learner gave, not one read from their goals", async () => {
    const user = await enrolledLearner();

    const noticed = foundRow(
      await db
        .insert(tables.profileAnswers)
        .values({
          answeredAt: new Date(),
          origin: "noticed",
          outcome: "answered",
          question: "work",
          userId: user.id,
          version: 1,
        })
        .returning(),
    );

    await settleLearnerOnboardingMissions({ userId: user.id });

    await expect(readRecord(user.id)).resolves.toMatchObject({ done: [] });

    await db
      .update(tables.profileAnswers)
      .set({ origin: "said" })
      .where(eq(tables.profileAnswers.id, noticed.id));

    await settleLearnerOnboardingMissions({ userId: user.id });

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.arrayContaining(["personalize"]),
    });
  });

  it.each<[string, "exam" | "language" | "learn", OnboardingAnswerInput]>([
    ["a skipped reason", "language", { question: "reason", reason: null }],
    ["skipped known subjects", "exam", { level: null, question: "level" }],
  ])("doesn't count %s as personalizing", async (_name, kind, input) => {
    const user = await enrolledLearner();

    const goal = await goalFixture({
      details: { answered: ["buddy"] },
      kind,
      planRevealedAt: null,
      targetLanguage: kind === "language" ? "es" : null,
      userId: user.id,
    });

    await expect(answerPathOnboardingQuestion({ goalId: goal.id, input })).resolves.toMatchObject({
      status: "saved",
    });

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.not.arrayContaining(["personalize"]),
    });
  });

  it("counts the subjects an exam learner already knows as personalizing", async () => {
    const user = await enrolledLearner();

    const goal = await goalFixture({
      details: { answered: ["buddy"] },
      kind: "exam",
      planRevealedAt: null,
      userId: user.id,
    });

    await answerPathOnboardingQuestion({
      goalId: goal.id,
      input: { knownSubjects: ["Math"], level: null, question: "level" },
    });

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.arrayContaining(["personalize"]),
    });
  });

  it("counts only a plan change the learner made, not one the system made", async () => {
    const user = await enrolledLearner();
    const goal = await goalFixture({ userId: user.id });
    const plan = await planFixture({ goalId: goal.id });

    await planChangeFixture({ kind: "relearn", payload: { source: "system" }, planId: plan.id });
    await planChangeFixture({ kind: "edited", payload: { source: "notice" }, planId: plan.id });
    await settleLearnerOnboardingMissions({ userId: user.id });

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.not.arrayContaining(["editPlan"]),
    });

    await planChangeFixture({ kind: "edited", payload: { source: "learner" }, planId: plan.id });
    await settleLearnerOnboardingMissions({ userId: user.id });

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.arrayContaining(["editPlan"]),
    });
  });

  it("keeps a step done after its record is gone", async () => {
    const user = await enrolledLearner();

    const saved = foundRow(
      await db
        .insert(tables.savedLessons)
        .values({ goalId: randomUUID(), lessonId: randomUUID(), title: "Saved", userId: user.id })
        .returning(),
    );

    await settleLearnerOnboardingMissions({ userId: user.id });
    await db.delete(tables.savedLessons).where(eq(tables.savedLessons.id, saved.id));
    await settleLearnerOnboardingMissions({ userId: user.id });

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.arrayContaining(["saveLesson"]),
    });
  });

  it("reports First steps finished once, on the See plan press that finished it", async () => {
    const user = await enrolledLearner({ done: ["goal", "personalize", "lesson"] });
    const goal = await goalFixture({ planRevealedAt: null, userId: user.id });
    await builtPlanFixture({ goalId: goal.id });

    const first = await markPlanRevealed(goal.id);
    const again = await markPlanRevealed(goal.id);

    expect(first).toMatchObject({ onboardingMissions: { finished: ["firstSteps"] } });
    expect(again).toMatchObject({ onboardingMissions: { finished: [] } });

    await expect(getOnboardingMissions()).resolves.toMatchObject({
      onboardingMissions: {
        finished: [],
        missions: expect.arrayContaining([
          { done: 4, key: "firstSteps", state: "done", steps: expect.any(Array), total: 4 },
        ]),
      },
    });
  });

  it("skips and restores missions and steps, and ends once every mission is done or skipped", async () => {
    const user = await enrolledLearner({ done: ["goal"] });

    await skipOnboardingMissions({ keys: ["placement", "courses"] });
    const chapter = await restoreOnboardingMissionSkip({ key: "chapterTest" });
    const courses = await readRecord(user.id);

    expect(chapter.status).toBe("ready");
    expect(courses?.skipped.toSorted()).toStrictEqual(["courseGoal", "placement"]);

    await skipOnboardingMissions({ keys: ["call", "languages", "askBuddy"] });
    await restoreOnboardingMissionSkip({ key: "call" });

    const restored = await readRecord(user.id);

    expect(restored?.skipped.toSorted()).toStrictEqual([
      "askBuddy",
      "courseGoal",
      "languageGoal",
      "levelTest",
      "placement",
      "pronunciation",
    ]);

    const all = await skipOnboardingMissions({
      keys: ["firstSteps", "studyTools", "practice", "courses", "languages", "exams"],
    });

    expect(all).toStrictEqual({ onboardingMissions: null, status: "ready" });
    await expect(readRecord(user.id)).resolves.toMatchObject({ resolvedAt: expect.any(Date) });

    await expect(restoreOnboardingMissionSkip({ key: "exams" })).resolves.toStrictEqual({
      status: "ended",
    });
  });

  it("skips one Practice step without skipping the Practice mission", async () => {
    expect(ONBOARDING_STEP_KEYS.filter((step) => isOnboardingMissionKey(step))).toStrictEqual([]);

    await enrolledLearner();
    const result = await skipOnboardingMissions({ keys: ["pathPractice"] });

    expect(result).toMatchObject({
      onboardingMissions: {
        missions: expect.arrayContaining([
          expect.objectContaining({
            key: "practice",
            state: "open",
            steps: [
              expect.objectContaining({ key: "pathPractice", state: "skipped" }),
              expect.objectContaining({ key: "review", state: "open" }),
              expect.objectContaining({ key: "mistakes", state: "open" }),
              expect.objectContaining({ key: "challenge", state: "open" }),
            ],
          }),
        ]),
      },
    });
  });

  it("keeps both a skip and a completion sent at the same time, and the same skip sent twice", async () => {
    const user = await enrolledLearner();

    await db
      .insert(tables.savedLessons)
      .values({ goalId: randomUUID(), lessonId: randomUUID(), title: "Saved", userId: user.id });

    await Promise.all([
      skipOnboardingMissions({ keys: ["exams"] }),
      skipOnboardingMissions({ keys: ["exams"] }),
      settleLearnerOnboardingMissions({ userId: user.id }),
    ]);

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: ["saveLesson"],
      skipped: ["exams"],
    });
  });

  it("leads to the next step the learner can do and says why a blocked one can't start", async () => {
    const user = await enrolledLearner({ done: ["goal"] });
    await db.update(tables.users).set({ isAnonymous: true }).where(eq(tables.users.id, user.id));
    const goal = await goalFixture({ planRevealedAt: null, userId: user.id });
    await learningProfileFixture({ activeGoalId: goal.id, userId: user.id });

    const result = await getOnboardingMissions();

    if (result.status !== "ready" || !result.onboardingMissions) {
      throw new Error("Expected onboarding missions");
    }

    const steps = result.onboardingMissions.missions.flatMap((mission) => mission.steps);
    const step = (key: OnboardingStepKey) => steps.find((item) => item.key === key);

    expect(result.onboardingMissions.next).toStrictEqual({
      mission: "firstSteps",
      step: "personalize",
    });

    expect(step("askBuddy")).toStrictEqual({
      blockedBy: "account",
      key: "askBuddy",
      state: "open",
    });

    expect(step("levelTest")).toStrictEqual({ blockedBy: "goal", key: "levelTest", state: "open" });

    expect(step("mindMap")).toStrictEqual({
      key: "mindMap",
      opens: { kind: "mindMaps" },
      state: "open",
    });
  });

  it("leads Personalize to a language's questions left for later, after its plan is revealed", async () => {
    const user = await enrolledLearner({ done: ["goal", "languageGoal", "plan", "lesson"] });

    const goal = await goalFixture({
      details: { answered: ["buddy"] },
      kind: "language",
      questionsLaterAt: new Date(),
      targetLanguage: "es",
      userId: user.id,
    });

    const view = await loadOnboardingMissionsView({ goalId: goal.id, userId: user.id });
    const personalize = view?.missions[0]?.steps.find((step) => step.key === "personalize");

    expect(personalize).toMatchObject({ opens: { goalId: goal.id, kind: "setup" } });
  });

  it("celebrates Exams once when a later exam brings an essay, which still counts once written", async () => {
    const user = await enrolledLearner({ done: ["goal", "examGoal", "focus"] });
    await goalFixture({ kind: "exam", userId: user.id });
    await learningEventFixture({ endedAt: new Date(), kind: "mock", userId: user.id });

    const first = await settleLearnerOnboardingMissions({ userId: user.id });

    const written = await examBlueprintFixture({
      structure: blueprintStructure({
        mock: {
          scoring: { description: "How scored", method: "raw" },
          sections: [
            {
              day: null,
              kind: "written",
              minutes: 70,
              name: "Written test",
              questions: 1,
              tasks: [
                { count: 1, description: "Explain a cause", key: "short", lines: 20, points: 70 },
              ],
            },
          ],
          timeLimitMinutes: 70,
          totalQuestions: 1,
        },
      }),
    });

    const goal = await goalFixture({ examBlueprintId: written.id, kind: "exam", userId: user.id });
    const session = await studySessionFixture({ goalId: goal.id, userId: user.id });
    await studySessionBlockFixture({ kind: "produce", sessionId: session.id, status: "completed" });

    const second = await settleLearnerOnboardingMissions({ userId: user.id });
    const view = await loadOnboardingMissionsView({ userId: user.id });

    expect([...first.finished, ...second.finished]).toStrictEqual(["exams"]);

    expect(view?.missions.find((mission) => mission.key === "exams")).toMatchObject({
      done: 4,
      state: "done",
      total: 4,
    });
  });

  it("leaves See your plan undone for a goal whose plan isn't built", async () => {
    const user = await enrolledLearner();
    const goal = await goalFixture({ planRevealedAt: null, userId: user.id });

    await markPlanRevealed(goal.id);

    await expect(
      db.$count(
        tables.followUps,
        matching.followUps({ kind: "rememberOnboarding", userId: user.id }),
      ),
    ).resolves.toBe(0);

    await expect(readRecord(user.id)).resolves.toMatchObject({
      done: expect.not.arrayContaining(["plan"]),
    });

    await expect(
      db.query.goals.findFirst({ where: { id: goal.id } }).then(foundRow),
    ).resolves.toMatchObject({ planRevealedAt: null });
  });

  it("shows none on a company's plan, and keeps them for the learner's own", async () => {
    const [user, brand] = await Promise.all([enrolledLearner(), brandFixture()]);

    const [own, company] = await Promise.all([
      goalFixture({ userId: user.id }),
      goalFixture({ organizationId: brand.id, userId: user.id }),
    ]);

    await expect(
      loadOnboardingMissionsView({ goalId: company.id, userId: user.id }),
    ).resolves.toBeNull();

    await expect(
      loadOnboardingMissionsView({ goalId: own.id, userId: user.id }),
    ).resolves.not.toBeNull();
  });

  it("does nothing for a learner without missions", async () => {
    const user = await userFixture();

    await expect(
      db.transaction((tx) => settleOnboardingMissions(tx, { userId: user.id })),
    ).resolves.toStrictEqual({ finished: [] });

    await expect(readRecord(user.id)).resolves.toBeUndefined();
  });
});
