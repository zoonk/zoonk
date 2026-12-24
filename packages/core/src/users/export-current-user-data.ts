import "server-only";
import { prisma } from "@zoonk/db";
import { normalizeEmailAddress } from "@zoonk/utils/string";
import { readLearningProfile } from "../learner/facts/learning-profile";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { getRequestInstant } from "../learner/facts/request-instant";
import { loadMemoryExport } from "../memory/_utils/memory-export";
import { findLearningProfileView } from "../profile/_utils/learning-profile-view";
import {
  loadBuddyExport,
  loadLanguageExport,
  loadStartExport,
  loadStudyExport,
  loadUsageExport,
} from "./_utils/account-export-sections";
import { byCreation } from "./_utils/by-creation";
import { getSession } from "./get-session";

function loadGoals(userId: string) {
  return prisma.orm.public.Goal.where({ userId })
    .orderBy(byCreation)
    .include("plan", (plan) =>
      plan
        .include("changes", (changes) => changes.orderBy(byCreation))
        .include("items", (items) => items.orderBy((item) => item.position.asc())),
    )
    .all();
}

/** Brain Power is stored as a big integer, which JSON can't hold; a learner's total fits a number. */
async function loadProgressTotals(userId: string) {
  const totals = await prisma.orm.public.UserProgress.where({ userId }).first();
  return totals ? { ...totals, totalBrainPower: Number(totals.totalBrainPower) } : null;
}

function loadProgress(userId: string) {
  return Promise.all([
    loadProgressTotals(userId),
    prisma.orm.public.DailyProgress.where({ userId })
      .orderBy((row) => row.date.asc())
      .all(),
    prisma.orm.public.LearningEvent.where({ userId })
      .orderBy([(row) => row.startedAt.asc(), (row) => row.id.asc()])
      .all(),
  ]);
}

function loadLearnerModel(userId: string) {
  return Promise.all([
    prisma.orm.public.LearnerSkill.where({ userId }).orderBy(byCreation).all(),
    // oxlint-disable-next-line zoonk/visible-mistakes -- The export holds everything kept about the learner, a mock's misses included.
    prisma.orm.public.Mistake.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.MistakePracticeRound.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.Milestone.where({ userId })
      .orderBy((row) => row.earnedAt.asc())
      .all(),
    prisma.orm.public.Certificate.where({ userId }).orderBy(byCreation).all(),
  ]);
}

/** Requires sign-in; uncached export reflects currently stored personal data. */
export async function exportCurrentUserData() {
  const session = await getSession();

  if (!session) {
    return null;
  }

  const userId = session.user.id;

  const [
    account,
    profile,
    goals,
    [progress, dailyProgress, learningEvents],
    attempts,
    [skills, mistakes, mistakePracticeRounds, milestones, certificates],
    memory,
    feedbackMessages,
    buddy,
    study,
    language,
    start,
    usage,
    profileAnswers,
    conditions,
    learningProfile,
    brands,
    sayings,
  ] = await Promise.all([
    prisma.orm.public.User.where({ id: userId })
      .select("createdAt", "email", "emailVerified", "image", "name", "username")
      .firstOrThrow(),
    findLearningProfileView({
      knownProfile: readLearningProfile(userId),
      readRecentCountries,
      userId,
    }),
    loadGoals(userId),
    loadProgress(userId),
    prisma.orm.public.Attempt.where({ userId })
      .orderBy([(attempt) => attempt.answeredAt.asc(), (attempt) => attempt.id.asc()])
      .all(),
    loadLearnerModel(userId),
    loadMemoryExport(userId),
    prisma.orm.public.Feedback.where({ userId }).orderBy(byCreation).all(),
    loadBuddyExport(userId),
    loadStudyExport(userId),
    loadLanguageExport(userId),
    loadStartExport(userId),
    loadUsageExport(userId),
    prisma.orm.public.ProfileAnswer.where({ userId })
      .orderBy((row) => row.question.asc())
      .all(),
    prisma.orm.public.LearnerCondition.where({ userId })
      .orderBy((row) => row.condition.asc())
      .all(),
    readLearningProfile(userId),
    prisma.orm.public.BrandPerson.where({ userId })
      .orderBy((row) => row.createdAt.asc())
      .include("organization", (organization) => organization.select("name", "slug"))
      .all(),
    prisma.orm.public.LearnerSaying.where({ userId }).orderBy(byCreation).all(),
  ]);

  const { emailVerified, ...accountFields } = account;

  // An unverified address may be someone else's, so only the account's own switch shows.
  const newsletter = await prisma.orm.public.NewsletterSubscriber.where(
    emailVerified ? { email: normalizeEmailAddress(account.email) } : { userId },
  )
    .select("locale", "source", "subscribedAt", "unsubscribedAt")
    .first();

  return {
    account: accountFields,
    addressForm: learningProfile?.addressForm ?? null,
    answers: { attempts },
    brands,
    buddy,
    conditions: conditions.map(({ condition, note, createdAt }) => ({
      condition,
      createdAt,
      note,
    })),
    exportedAt: await getRequestInstant(),
    feedback: { messages: feedbackMessages.map(({ status: _status, ...message }) => message) },
    goals,
    language,
    learnerModel: { certificates, milestones, mistakePracticeRounds, mistakes, skills },
    memory,
    newsletter,
    profile,
    profileAnswers: profileAnswers.map(({ question, outcome, version, answeredAt }) => ({
      answeredAt,
      outcome,
      question,
      version,
    })),
    progress: { daily: dailyProgress, learningEvents, totals: progress },
    sayings,
    start,
    study,
    usage,
  };
}
