import { and, prisma } from "@zoonk/db";
import { getRetentionEnd } from "../../spoken-takes/_utils/kept-recordings";
import { byCreation } from "./by-creation";

/**
 * Model bookkeeping is not part of the learner's personal export. Rows are read whole and lose these
 * columns here, so a column added later is exported without anyone listing it.
 */
function withoutModelFields<
  Row extends { model: unknown; promptVersion: unknown; runId: unknown },
>({ model: _model, promptVersion: _promptVersion, runId: _runId, ...row }: Row) {
  return row;
}

async function loadBuddyConversations(userId: string) {
  const threads = await prisma.orm.public.LessonQuestionThread.where({ userId })
    .orderBy(byCreation)
    .include("questions", (questions) => questions.orderBy(byCreation))
    .all();

  return threads.map((thread) => ({
    ...thread,
    questions: thread.questions.map((question) => {
      const {
        finishReason: _finishReason,
        generationRevision: _generationRevision,
        provider: _provider,
        requestFingerprint: _requestFingerprint,
        requestId: _requestId,
        requestedModel: _requestedModel,
        ...kept
      } = withoutModelFields(question);

      return kept;
    }),
  }));
}

export async function loadBuddyExport(userId: string) {
  const [conversations, exampleLines] = await Promise.all([
    loadBuddyConversations(userId),
    prisma.orm.public.StepExampleLine.where({ userId }).orderBy(byCreation).all(),
  ]);

  return { conversations, exampleLines: exampleLines.map((line) => withoutModelFields(line)) };
}

export async function loadStudyExport(userId: string) {
  const [sessions, mockExams, examResults] = await Promise.all([
    prisma.orm.public.StudySession.where({ userId })
      .orderBy(byCreation)
      .include("blocks", (blocks) => blocks.orderBy((block) => block.position.asc()))
      .all(),
    prisma.orm.public.MockExam.where({ userId })
      .orderBy(byCreation)
      .include("answers", (answers) => answers.orderBy(byCreation))
      .all(),
    prisma.orm.public.ExamResult.where({ userId }).orderBy(byCreation).all(),
  ]);

  return { examResults, mockExams, sessions };
}

/** Held takes waiting to count are left out: they're the answers they become. */
async function loadDisputedTakes(userId: string) {
  const takes = await prisma.orm.public.SpokenTake.where((row) =>
    and(row.disputedAt.isNotNull(), row.userId.eq(userId)),
  )
    .orderBy([(row) => row.disputedAt.asc(), (row) => row.id.asc()])
    .select("disputedAt", "language", "recordingUrl", "targetText")
    .all();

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
    prisma.orm.public.LanguageSkillLevel.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.LearnerWord.where({ userId })
      .orderBy([(row) => row.learnedAt.asc(), (row) => row.id.asc()])
      .all(),
    prisma.orm.public.WordMeaningReview.where({ userId })
      .orderBy((row) => row.lastReviewedAt.asc())
      .all(),
    prisma.orm.public.PronunciationReview.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.LanguageConversation.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.LearnerCallScenario.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.MistakePattern.where({ userId }).orderBy(byCreation).all(),
    loadDisputedTakes(userId),
    prisma.orm.public.LearnerLanguage.where({ userId }).orderBy(byCreation).all(),
  ]);

  return {
    callScenarios: callScenarios.map((scenario) => withoutModelFields(scenario)),
    calls: calls.map((call) => {
      const { liveModel: _liveModel, ...kept } = withoutModelFields(call);
      return kept;
    }),
    disputedTakes,
    levels,
    mistakePatterns: mistakePatterns.map((pattern) => withoutModelFields(pattern)),
    pronunciationReviews,
    readingScripts,
    wordMeaningReviews,
    words,
  };
}

/** Excludes private source file addresses. */
export async function loadStartExport(userId: string) {
  const [drafts, sources, goalSources, instrumentWaitlist, missions] = await Promise.all([
    prisma.orm.public.OnboardingDraft.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.LearnerSource.where({ userId })
      .orderBy(byCreation)
      .include("source", (source) => source.select("kind", "mimeType", "publisher", "title", "url"))
      .all(),
    prisma.orm.public.GoalSource.where((row) => row.goal.some((goal) => goal.userId.eq(userId)))
      .orderBy([
        (row) => row.createdAt.asc(),
        (row) => row.goalId.asc(),
        (row) => row.sourceId.asc(),
      ])
      .all(),
    prisma.orm.public.InstrumentWaitlistEntry.where({ userId }).orderBy(byCreation).all(),
    prisma.orm.public.OnboardingMissions.where({ userId }).first(),
  ]);

  return {
    drafts: drafts.map(({ runId: _runId, ...draft }) => draft),
    goalSources,
    instrumentWaitlist,
    missions,
    sources,
  };
}

/** Excludes Zoonk's internal costs. */
export async function loadUsageExport(userId: string) {
  const records = await prisma.orm.public.UsageRecord.where({ userId }).orderBy(byCreation).all();
  return records.map(({ costMicros: _costMicros, ...record }) => record);
}
