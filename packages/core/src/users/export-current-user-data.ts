import "server-only";
import { prisma } from "@zoonk/db";
import { normalizeEmailAddress } from "@zoonk/utils/string";
import { readLearningProfile } from "../learner/facts/learning-profile";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { getRequestInstant } from "../learner/facts/request-instant";
import { loadMemoryExport } from "../memory/_utils/memory-export";
import { findLearningProfileView } from "../profile/_utils/learning-profile-view";
import { readCompanyCopies } from "../teams/data/copy-for-person";
import {
  loadBuddyExport,
  loadLanguageExport,
  loadStartExport,
  loadStudyExport,
  loadUsageExport,
} from "./_utils/account-export-sections";
import { getSession } from "./get-session";

const byCreation = [{ createdAt: "asc" as const }, { id: "asc" as const }];
const byAnswer = [{ answeredAt: "asc" as const }, { id: "asc" as const }];

function loadGoals(userId: string) {
  return prisma.goal.findMany({
    include: {
      plan: {
        include: { changes: { orderBy: byCreation }, items: { orderBy: { position: "asc" } } },
      },
    },
    orderBy: byCreation,
    where: { userId },
  });
}

/** Brain Power is stored as a big integer, which JSON can't hold; a learner's total fits a number. */
async function loadProgressTotals(userId: string) {
  const totals = await prisma.userProgress.findUnique({ where: { userId } });
  return totals ? { ...totals, totalBrainPower: Number(totals.totalBrainPower) } : null;
}

function loadProgress(userId: string) {
  return Promise.all([
    loadProgressTotals(userId),
    prisma.dailyProgress.findMany({ orderBy: { date: "asc" }, where: { userId } }),
    prisma.learningEvent.findMany({
      orderBy: [{ startedAt: "asc" }, { id: "asc" }],
      where: { userId },
    }),
  ]);
}

function loadLearnerModel(userId: string) {
  return Promise.all([
    prisma.learnerSkill.findMany({ orderBy: byCreation, where: { userId } }),
    // oxlint-disable-next-line zoonk/visible-mistakes -- The export holds everything kept about the learner, a mock's misses included.
    prisma.mistake.findMany({ orderBy: byCreation, where: { userId } }),
    prisma.mistakePracticeRound.findMany({ orderBy: byCreation, where: { userId } }),
    prisma.milestone.findMany({ orderBy: { earnedAt: "asc" }, where: { userId } }),
    prisma.certificate.findMany({ orderBy: byCreation, where: { userId } }),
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
    companies,
  ] = await Promise.all([
    prisma.user.findUniqueOrThrow({
      select: {
        createdAt: true,
        email: true,
        emailVerified: true,
        image: true,
        name: true,
        username: true,
      },
      where: { id: userId },
    }),
    findLearningProfileView({
      knownProfile: readLearningProfile(userId),
      readRecentCountries,
      userId,
    }),
    loadGoals(userId),
    loadProgress(userId),
    prisma.attempt.findMany({ orderBy: byAnswer, where: { userId } }),
    loadLearnerModel(userId),
    loadMemoryExport(userId),
    prisma.feedback.findMany({ omit: { status: true }, orderBy: byCreation, where: { userId } }),
    loadBuddyExport(userId),
    loadStudyExport(userId),
    loadLanguageExport(userId),
    loadStartExport(userId),
    loadUsageExport(userId),
    prisma.profileAnswer.findMany({ orderBy: { question: "asc" }, where: { userId } }),
    prisma.learnerCondition.findMany({ orderBy: { condition: "asc" }, where: { userId } }),
    readLearningProfile(userId),
    prisma.brandPerson.findMany({
      include: { organization: { select: { name: true, slug: true } } },
      orderBy: { createdAt: "asc" },
      where: { userId },
    }),
    prisma.learnerSaying.findMany({ orderBy: byCreation, where: { userId } }),
    readCompanyCopies(userId),
  ]);

  const { emailVerified, ...accountFields } = account;

  // An unverified address may be someone else's, so only the account's own switch shows.
  const newsletter = await prisma.newsletterSubscriber.findFirst({
    select: { locale: true, source: true, subscribedAt: true, unsubscribedAt: true },
    where: emailVerified ? { email: normalizeEmailAddress(account.email) } : { userId },
  });

  return {
    account: accountFields,
    addressForm: learningProfile?.addressForm ?? null,
    answers: { attempts },
    brands,
    buddy,
    companies,
    conditions: conditions.map(({ condition, note, createdAt }) => ({
      condition,
      createdAt,
      note,
    })),
    exportedAt: await getRequestInstant(),
    feedback: { messages: feedbackMessages },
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
