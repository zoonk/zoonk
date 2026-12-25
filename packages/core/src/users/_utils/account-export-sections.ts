import { asc, db } from "@zoonk/db";
import { getRetentionEnd } from "../../spoken-takes/_utils/kept-recordings";

type SortedBy<Column extends string> = Record<Column, Parameters<typeof asc>[0]>;

export const byCreation = (row: SortedBy<"createdAt" | "id">) => [asc(row.createdAt), asc(row.id)];
export const byAnswer = (row: SortedBy<"answeredAt" | "id">) => [asc(row.answeredAt), asc(row.id)];

/** Model bookkeeping is not part of the learner's personal export. */
const MODEL_FIELDS = { model: false, promptVersion: false, runId: false } as const;

function loadBuddyConversations(userId: string) {
  return db.query.lessonQuestionThreads.findMany({
    orderBy: byCreation,
    where: { userId },
    with: {
      questions: {
        columns: {
          ...MODEL_FIELDS,
          finishReason: false,
          generationRevision: false,
          provider: false,
          requestFingerprint: false,
          requestId: false,
          requestedModel: false,
        },
        orderBy: byCreation,
      },
    },
  });
}

export async function loadBuddyExport(userId: string) {
  const [conversations, exampleLines] = await Promise.all([
    loadBuddyConversations(userId),
    db.query.stepExampleLines.findMany({
      columns: MODEL_FIELDS,
      orderBy: byCreation,
      where: { userId },
    }),
  ]);

  return { conversations, exampleLines };
}

export async function loadStudyExport(userId: string) {
  const [sessions, mockExams, examResults] = await Promise.all([
    db.query.studySessions.findMany({
      orderBy: byCreation,
      where: { userId },
      with: { blocks: { orderBy: { position: "asc" } } },
    }),
    db.query.mockExams.findMany({
      orderBy: byCreation,
      where: { userId },
      with: { answers: { orderBy: byCreation } },
    }),
    db.query.examResults.findMany({ orderBy: byCreation, where: { userId } }),
  ]);

  return { examResults, mockExams, sessions };
}

/** Held takes waiting to count are left out: they're the answers they become. */
async function loadDisputedTakes(userId: string) {
  const takes = await db.query.spokenTakes.findMany({
    columns: { disputedAt: true, language: true, recordingUrl: true, targetText: true },
    orderBy: (row) => [asc(row.disputedAt), asc(row.id)],
    where: { disputedAt: { isNotNull: true }, userId },
  });

  return takes.flatMap(({ disputedAt, language, recordingUrl, targetText }) =>
    disputedAt
      ? [
          {
            deletesAt: getRetentionEnd(disputedAt),
            disputedAt,
            language,
            recordingUrl,
            sentence: targetText,
          },
        ]
      : [],
  );
}

export async function loadLanguageExport(userId: string) {
  const [
    levels,
    words,
    wordMeaningReviews,
    pronunciationReviews,
    calls,
    callScenarios,
    mistakePatterns,
    disputedTakes,
    readingScripts,
  ] = await Promise.all([
    db.query.languageSkillLevels.findMany({ orderBy: byCreation, where: { userId } }),
    db.query.learnerWords.findMany({
      orderBy: (row) => [asc(row.learnedAt), asc(row.id)],
      where: { userId },
    }),
    db.query.wordMeaningReviews.findMany({ orderBy: { lastReviewedAt: "asc" }, where: { userId } }),
    db.query.pronunciationReviews.findMany({ orderBy: byCreation, where: { userId } }),
    db.query.languageConversations.findMany({
      columns: { ...MODEL_FIELDS, liveModel: false },
      orderBy: byCreation,
      where: { userId },
    }),
    db.query.learnerCallScenarios.findMany({
      columns: MODEL_FIELDS,
      orderBy: byCreation,
      where: { userId },
    }),
    db.query.mistakePatterns.findMany({
      columns: MODEL_FIELDS,
      orderBy: byCreation,
      where: { userId },
    }),
    loadDisputedTakes(userId),
    db.query.learnerLanguages.findMany({ orderBy: byCreation, where: { userId } }),
  ]);

  return {
    callScenarios,
    calls,
    disputedTakes,
    levels,
    mistakePatterns,
    pronunciationReviews,
    readingScripts,
    wordMeaningReviews,
    words,
  };
}

/** Excludes private source file addresses. */
export async function loadStartExport(userId: string) {
  const [drafts, sources, goalSources, instrumentWaitlist, missions] = await Promise.all([
    db.query.onboardingDrafts.findMany({
      columns: { runId: false },
      orderBy: byCreation,
      where: { userId },
    }),
    db.query.learnerSources.findMany({
      orderBy: byCreation,
      where: { userId },
      with: {
        source: {
          columns: { kind: true, mimeType: true, publisher: true, title: true, url: true },
        },
      },
    }),
    db.query.goalSources.findMany({
      orderBy: (row) => [asc(row.createdAt), asc(row.goalId), asc(row.sourceId)],
      where: { goal: { userId } },
    }),
    db.query.instrumentWaitlistEntries.findMany({ orderBy: byCreation, where: { userId } }),
    db.query.onboardingMissions.findFirst({ where: { userId } }),
  ]);

  return { drafts, goalSources, instrumentWaitlist, missions: missions ?? null, sources };
}

/** Excludes Zoonk's internal costs. */
export function loadUsageExport(userId: string) {
  return db.query.usageRecords.findMany({
    columns: { costMicros: false },
    orderBy: byCreation,
    where: { userId },
  });
}
