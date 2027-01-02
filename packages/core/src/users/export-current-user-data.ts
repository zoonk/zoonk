import "server-only";
import { asc, db, foundRow } from "@zoonk/db";
import { normalizeEmailAddress } from "@zoonk/utils/string";
import { readLearningProfile } from "../learner/facts/learning-profile";
import { readRecentCountries } from "../learner/facts/recent-countries";
import { getRequestInstant } from "../learner/facts/request-instant";
import { loadMemoryExport } from "../memory/_utils/memory-export";
import { findLearningProfileView } from "../profile/_utils/learning-profile-view";
import { readCompanyCopies } from "../teams/data/copy-for-person";
import {
  byAnswer,
  byCreation,
  loadBuddyExport,
  loadLanguageExport,
  loadStartExport,
  loadStudyExport,
  loadUsageExport,
} from "./_utils/account-export-sections";
import { loadPageExport } from "./_utils/page-export";
import { getSession } from "./get-session";

function loadGoals(userId: string) {
  return db.query.goals.findMany({
    orderBy: byCreation,
    where: { userId },
    with: {
      plan: { with: { changes: { orderBy: byCreation }, items: { orderBy: { position: "asc" } } } },
    },
  });
}

/** Brain Power is stored as a big integer, which JSON can't hold; a learner's total fits a number. */
async function loadProgressTotals(userId: string) {
  const totals = await db.query.userProgress.findFirst({ where: { userId } });
  return totals ? { ...totals, totalBrainPower: Number(totals.totalBrainPower) } : null;
}

function loadProgress(userId: string) {
  return Promise.all([
    loadProgressTotals(userId),
    db.query.dailyProgress.findMany({ orderBy: { date: "asc" }, where: { userId } }),
    db.query.learningEvents.findMany({
      orderBy: (row) => [asc(row.startedAt), asc(row.id)],
      where: { userId },
    }),
  ]);
}

function loadLearnerModel(userId: string) {
  return Promise.all([
    db.query.learnerSkills.findMany({ orderBy: byCreation, where: { userId } }),
    // oxlint-disable-next-line zoonk/visible-mistakes -- The export holds everything kept about the learner, a mock's misses included.
    db.query.mistakes.findMany({ orderBy: byCreation, where: { userId } }),
    db.query.mistakePracticeRounds.findMany({ orderBy: byCreation, where: { userId } }),
    db.query.milestones.findMany({ orderBy: { earnedAt: "asc" }, where: { userId } }),
    db.query.certificates.findMany({ orderBy: byCreation, where: { userId } }),
    db.query.skillTests.findMany({
      columns: { questions: false, right: false },
      orderBy: { startedAt: "asc" },
      where: { userId },
    }),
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
    [skills, mistakes, mistakePracticeRounds, milestones, certificates, skillTests],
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
    brandLessons,
    follows,
    sayings,
    companies,
    page,
  ] = await Promise.all([
    db.query.users
      .findFirst({
        columns: {
          createdAt: true,
          email: true,
          emailVerified: true,
          image: true,
          name: true,
          username: true,
        },
        where: { id: userId },
      })
      .then(foundRow),
    findLearningProfileView({
      knownProfile: readLearningProfile(userId),
      readRecentCountries,
      userId,
    }),
    loadGoals(userId),
    loadProgress(userId),
    db.query.attempts.findMany({ orderBy: byAnswer, where: { userId } }),
    loadLearnerModel(userId),
    loadMemoryExport(userId),
    db.query.feedback.findMany({
      columns: { status: false },
      orderBy: byCreation,
      where: { userId },
    }),
    loadBuddyExport(userId),
    loadStudyExport(userId),
    loadLanguageExport(userId),
    loadStartExport(userId),
    loadUsageExport(userId),
    db.query.profileAnswers.findMany({ orderBy: { question: "asc" }, where: { userId } }),
    db.query.learnerConditions.findMany({ orderBy: { condition: "asc" }, where: { userId } }),
    readLearningProfile(userId),
    db.query.brandPeople.findMany({
      orderBy: { createdAt: "asc" },
      where: { userId },
      with: { organization: { columns: { name: true, slug: true } } },
    }),
    db.query.brandFinishes.findMany({
      columns: { finishedAt: true, lessonTitle: true },
      orderBy: { finishedAt: "asc" },
      where: { userId },
      with: { organization: { columns: { name: true } } },
    }),
    db.query.follows.findMany({
      columns: { followedAt: true, seenAt: true },
      orderBy: { followedAt: "asc" },
      where: { handoverId: { isNull: true }, userId },
      with: {
        organization: { columns: { name: true, slug: true } },
        product: { columns: { name: true, slug: true } },
      },
    }),
    db.query.learnerSayings.findMany({ orderBy: byCreation, where: { userId } }),
    readCompanyCopies(userId),
    loadPageExport(userId),
  ]);

  const { emailVerified, ...accountFields } = account;

  // An unverified address may be someone else's, so only the account's own switch shows.
  const newsletter = await db.query.newsletterSubscribers.findFirst({
    columns: { locale: true, source: true, subscribedAt: true, unsubscribedAt: true },
    where: emailVerified ? { email: normalizeEmailAddress(account.email) } : { userId },
  });

  return {
    account: accountFields,
    addressForm: learningProfile?.addressForm ?? null,
    answers: {
      attempts: attempts.filter(
        (row) => !row.focusTestId || !skillTests.some((sitting) => sitting.id === row.focusTestId),
      ),
    },
    brandLessons,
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
    follows,
    goals,
    language,
    learnerModel: { certificates, milestones, mistakePracticeRounds, mistakes, skillTests, skills },
    memory,
    newsletter: newsletter ?? null,
    page,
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
