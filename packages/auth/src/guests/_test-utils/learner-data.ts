import { randomUUID } from "node:crypto";
import { db, eq, foundRow, matching, tables } from "@zoonk/db";
import { languageConversationFixture } from "@zoonk/testing/fixtures/language";

const STUDY_DAY = new Date("2026-09-20T00:00:00Z");
const STUDY_HOUR = 10;
const STUDY_WEEKDAY = 0;

export async function createLearner({ isAnonymous }: { isAnonymous: boolean }) {
  const id = randomUUID();

  await db
    .insert(tables.users)
    .values({
      email: `guest-link-${randomUUID()}@example.test`,
      id,
      isAnonymous,
      name: "Guest link learner",
    });

  await db.insert(tables.userProgress).values({ userId: id });

  return id;
}

export async function createAccountWithGuests() {
  const [accountId, firstGuestId, secondGuestId] = await Promise.all([
    createLearner({ isAnonymous: false }),
    createLearner({ isAnonymous: true }),
    createLearner({ isAnonymous: true }),
  ]);

  return { accountId, firstGuestId, secondGuestId };
}

/** This package can't depend on the shared fixtures. */
export async function createSkill() {
  const id = randomUUID();

  return db
    .insert(tables.skills)
    .values({
      description: "A test idea in one sentence",
      identityKey: `guest-link-skill-${id}`,
      language: "en",
      model: "test-model",
      name: `Guest link skill ${id}`,
      normalizedName: `guest link skill ${id}`,
      promptVersion: "test",
      runId: `test-run-${id}`,
    })
    .returning()
    .then(foundRow);
}

export function createGoal(userId: string) {
  return db
    .insert(tables.goals)
    .values({
      displayName: "Photosynthesis",
      kind: "learn",
      language: "en",
      prompt: "Learn photosynthesis",
      subjectIsDiscipline: false,
      title: "Photosynthesis",
      userId,
    })
    .returning()
    .then(foundRow);
}

export async function createLesson() {
  const id = randomUUID();

  return db
    .insert(tables.lessons)
    .values({
      description: "A test lesson",
      estimatedMinutes: 5,
      identityKey: `guest-link-lesson-${id}`,
      language: "en",
      level: "beginner",
      model: "test-model",
      normalizedTitle: `guest link lesson ${id}`,
      promptVersion: "test",
      runId: `test-run-${id}`,
      slug: `guest-link-lesson-${id}`,
      title: `Guest link lesson ${id}`,
    })
    .returning()
    .then(foundRow);
}

export async function seedLearnerData({
  brainPower,
  contentId,
  skillId,
  userId,
}: {
  brainPower: number;
  contentId: string;
  skillId: string;
  userId: string;
}) {
  const goal = await createGoal(userId);

  const studyTime = { hour: STUDY_HOUR, localDate: STUDY_DAY };

  await Promise.all([
    db.insert(tables.plans).values({ goalId: goal.id }),
    db
      .insert(tables.onboardingDrafts)
      .values({ language: "en", prompt: "Learn chemistry", timeZone: "UTC", userId }),
    db.insert(tables.learnerSkills).values({ reps: brainPower, skillId, userId }),
    db
      .insert(tables.attempts)
      .values({
        answer: {},
        durationMs: 1000,
        fromLesson: false,
        isCorrect: true,
        skillId,
        userId,
        ...studyTime,
      }),
    db
      .insert(tables.memoryFacts)
      .values({ category: "learning", origin: "said", statement: "Prefers examples", userId }),
    db
      .insert(tables.learningEvents)
      .values({ brainPower, kind: "lesson", startedAt: STUDY_DAY, userId, ...studyTime }),
    db.insert(tables.feedback).values({ message: "Loved it", userId }),
    db.insert(tables.milestones).values({ key: "star", kind: "glasses", userId }),
    db
      .insert(tables.dailyProgress)
      .values({ brainPowerEarned: brainPower, date: STUDY_DAY, dayOfWeek: STUDY_WEEKDAY, userId }),
    db.insert(tables.usageRecords).values({ kind: "lessonStart", targetId: randomUUID(), userId }),
    db
      .insert(tables.aiCalls)
      .values({
        contentScope: "personal",
        costUsd: 0.01,
        goalId: goal.id,
        latencyMs: 1000,
        model: "test-model",
        promptVersion: "test",
        provider: "test",
        requestedModel: "test-model",
        runId: `test-run-${contentId}`,
        task: "test-task",
        userId,
      }),
    languageConversationFixture({
      goalId: goal.id,
      language: "en",
      minutes: 5,
      scenario: {},
      targetLanguage: "es",
      titleSnapshot: "At the market",
      userId,
    }),
    db
      .insert(tables.mistakePatterns)
      .values({
        content: {},
        kind: "pattern",
        language: "es",
        model: "test-model",
        promptVersion: "test",
        runId: `test-run-${contentId}`,
        title: "Ser and estar",
        userId,
      }),
    db
      .insert(tables.mockExams)
      .values({ conditions: {}, goalId: goal.id, sectionStartedAt: STUDY_DAY, userId }),
    db.insert(tables.examResults).values({ examName: "Test exam", goalId: goal.id, userId }),
    db
      .insert(tables.evaluationRuns)
      .values({
        answers: [],
        contentScope: "personal",
        goalId: goal.id,
        inputHash: contentId,
        latencyMs: 1000,
        model: "test-model",
        promptVersion: "test",
        requestedModel: "test-model",
        runId: `test-run-${contentId}`,
        task: "test-task",
        userId,
      }),
    db
      .update(tables.userProgress)
      .set({ totalBrainPower: BigInt(brainPower) })
      .where(eq(tables.userProgress.userId, userId)),
  ]);

  await db
    .insert(tables.userLearningProfiles)
    .values({ activeGoalId: goal.id, buddyKind: "zu", buddyName: "Zuzu", userId });

  return { goal };
}

export async function countLearnerRows(userId: string) {
  const byUser = { userId };

  const counts = await Promise.all([
    db.$count(tables.goals, matching.goals(byUser)),
    db.$count(tables.onboardingDrafts, matching.onboardingDrafts(byUser)),
    db.$count(tables.learnerSkills, matching.learnerSkills(byUser)),
    db.$count(tables.attempts, matching.attempts(byUser)),
    db.$count(tables.memoryFacts, matching.memoryFacts(byUser)),
    db.$count(tables.learningEvents, matching.learningEvents(byUser)),
    db.$count(tables.feedback, matching.feedback(byUser)),
    db.$count(tables.milestones, matching.milestones(byUser)),
    db.$count(tables.dailyProgress, matching.dailyProgress(byUser)),
    db.$count(tables.usageRecords, matching.usageRecords(byUser)),
    db.$count(tables.aiCalls, matching.aiCalls(byUser)),
    db.$count(tables.languageConversations, matching.languageConversations(byUser)),
    db.$count(tables.mistakePatterns, matching.mistakePatterns(byUser)),
    db.$count(tables.mockExams, matching.mockExams(byUser)),
    db.$count(tables.examResults, matching.examResults(byUser)),
    db.$count(tables.evaluationRuns, matching.evaluationRuns(byUser)),
  ]);

  const [
    goals,
    drafts,
    skills,
    attempts,
    memory,
    events,
    feedback,
    milestones,
    days,
    usage,
    aiCalls,
    conversations,
    patterns,
    mocks,
    examResults,
    evaluations,
  ] = counts;

  return {
    aiCalls,
    attempts,
    conversations,
    days,
    drafts,
    evaluations,
    events,
    examResults,
    feedback,
    goals,
    memory,
    milestones,
    mocks,
    patterns,
    skills,
    usage,
  };
}

export function createCertificate({
  key = `es:${randomUUID()}`,
  userId,
}: {
  key?: string;
  userId: string;
}) {
  return db
    .insert(tables.certificates)
    .values({
      code: randomUUID().replaceAll("-", "").slice(0, 12).toUpperCase(),
      completedOn: new Date("2026-09-01T00:00:00Z"),
      createdAt: new Date("2026-09-01T00:00:00Z"),
      details: { canDo: [], lessonsStudied: 20, minutes: null },
      key,
      kind: "languageLevel",
      language: "en",
      level: "A1",
      targetLanguage: "es",
      userId,
    })
    .returning()
    .then(foundRow);
}
