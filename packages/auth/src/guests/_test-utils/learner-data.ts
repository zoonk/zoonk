import { randomUUID } from "node:crypto";
import { countRows, found, prisma } from "@zoonk/db";

const STUDY_DAY = new Date("2026-09-20T00:00:00Z");
const STUDY_HOUR = 10;
const STUDY_WEEKDAY = 0;

export async function createLearner({ isAnonymous }: { isAnonymous: boolean }) {
  const { id } = await prisma.orm.public.User.select("id").create({
    email: `guest-link-${randomUUID()}@example.test`,
    isAnonymous,
    name: "Guest link learner",
  });

  await prisma.orm.public.UserProgress.create({ userId: id });

  return id;
}

/** This package can't depend on the shared fixtures. */
export async function createSkill() {
  const id = randomUUID();

  return prisma.orm.public.Skill.create({
    description: "A test idea in one sentence",
    identityKey: `guest-link-skill-${id}`,
    language: "en",
    model: "test-model",
    name: `Guest link skill ${id}`,
    normalizedName: `guest link skill ${id}`,
    promptVersion: "test",
    runId: `test-run-${id}`,
  });
}

export function createGoal(userId: string) {
  return prisma.orm.public.Goal.create({
    displayName: "Photosynthesis",
    kind: "learn",
    language: "en",
    prompt: "Learn photosynthesis",
    subjectIsDiscipline: false,
    title: "Photosynthesis",
    userId,
  });
}

export async function createLesson() {
  const id = randomUUID();

  return prisma.orm.public.Lesson.create({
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
  });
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

  const studyTime = { hour: STUDY_HOUR, localDate: STUDY_DAY, weekday: STUDY_WEEKDAY };

  await Promise.all([
    prisma.orm.public.Plan.create({ goalId: goal.id }),
    prisma.orm.public.OnboardingDraft.create({
      language: "en",
      prompt: "Learn chemistry",
      timeZone: "UTC",
      userId,
    }),
    prisma.orm.public.LearnerSkill.create({ reps: brainPower, skillId, userId }),
    prisma.orm.public.Attempt.create({
      answer: {},
      durationMs: 1000,
      fromLesson: false,
      isCorrect: true,
      skillId,
      userId,
      ...studyTime,
    }),
    prisma.orm.public.MemoryFact.create({
      category: "learning",
      origin: "said",
      statement: "Prefers examples",
      userId,
    }),
    prisma.orm.public.LearningEvent.create({
      brainPower,
      kind: "lesson",
      startedAt: STUDY_DAY,
      userId,
      ...studyTime,
    }),
    prisma.orm.public.Feedback.create({ message: "Loved it", userId }),
    prisma.orm.public.Milestone.create({ key: "star", kind: "glasses", userId }),
    prisma.orm.public.DailyProgress.create({
      brainPowerEarned: brainPower,
      date: STUDY_DAY,
      dayOfWeek: STUDY_WEEKDAY,
      userId,
    }),
    prisma.orm.public.UsageRecord.create({ kind: "lessonStart", targetId: randomUUID(), userId }),
    prisma.orm.public.AiCall.create({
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
    prisma.orm.public.LanguageConversation.create({
      goalId: goal.id,
      kind: "practice",
      language: "en",
      level: "A2",
      minutes: 5,
      scenario: {},
      targetLanguage: "es",
      titleSnapshot: "At the market",
      userId,
    }),
    prisma.orm.public.MistakePattern.create({
      content: {},
      kind: "pattern",
      language: "es",
      model: "test-model",
      promptVersion: "test",
      runId: `test-run-${contentId}`,
      title: "Ser and estar",
      userId,
    }),
    prisma.orm.public.MockExam.create({
      conditions: {},
      goalId: goal.id,
      sectionStartedAt: STUDY_DAY,
      userId,
    }),
    prisma.orm.public.ExamResult.create({ examName: "Test exam", goalId: goal.id, userId }),
    prisma.orm.public.EvaluationRun.create({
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
    found(
      prisma.orm.public.UserProgress.where({ userId }).updateAll({
        totalBrainPower: BigInt(brainPower),
      }),
    ),
  ]);

  await prisma.orm.public.UserLearningProfile.create({
    activeGoalId: goal.id,
    buddyKind: "zu",
    buddyName: "Zuzu",
    userId,
  });

  return { goal };
}

export async function countLearnerRows(userId: string) {
  const byUser = { userId };

  const counts = await Promise.all([
    countRows(prisma.orm.public.Goal.where(byUser)),
    countRows(prisma.orm.public.OnboardingDraft.where(byUser)),
    countRows(prisma.orm.public.LearnerSkill.where(byUser)),
    countRows(prisma.orm.public.Attempt.where(byUser)),
    countRows(prisma.orm.public.MemoryFact.where(byUser)),
    countRows(prisma.orm.public.LearningEvent.where(byUser)),
    countRows(prisma.orm.public.Feedback.where(byUser)),
    countRows(prisma.orm.public.Milestone.where(byUser)),
    countRows(prisma.orm.public.DailyProgress.where(byUser)),
    countRows(prisma.orm.public.UsageRecord.where(byUser)),
    countRows(prisma.orm.public.AiCall.where(byUser)),
    countRows(prisma.orm.public.LanguageConversation.where(byUser)),
    countRows(prisma.orm.public.MistakePattern.where(byUser)),
    countRows(prisma.orm.public.MockExam.where(byUser)),
    countRows(prisma.orm.public.ExamResult.where(byUser)),
    countRows(prisma.orm.public.EvaluationRun.where(byUser)),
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
  return prisma.orm.public.Certificate.create({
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
  });
}
