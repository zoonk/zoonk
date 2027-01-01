import "server-only";
import { type GoalUnderstanding, type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { type ExamDescription } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { foundRow } from "@zoonk/db";
import { assignSittings, hasSeveralSittings } from "../../../exams/_utils/exam-sittings";
import { getKeptMonthStart } from "../../../exams/kept-month";
import { type ExamCandidate } from "../../../library/exams/find-exam";
import { type OnboardingExamDate } from "../onboarding-contract";

export type ExamFacts = {
  blueprintId: string | null;
  dates: OnboardingExamDate[];
  /** The year the learner named has no sitting left, so `dates` are the next sitting's. */
  pastYear: boolean;
  /** The official first day a lookup found, so the plan has its date before research runs. */
  targetDate: string | null;
};

type NamedExam = {
  /** The country whose exam it is, from the learner's words; null when they named none. */
  country?: string | null;
  examName: string;
  /** The month the learner named with the year (1 to 12), such as 3 in "in March". */
  examMonth?: number | null;
  examYear?: number | null;
  institution?: string | null;
  /** The position for a public-service exam, in the learner's words. */
  role?: string | null;
  /** What the learner typed, which may name the edition they mean ("in March"). */
  words?: string | null;
};

export type ExamLookup = {
  /** The exam fills several jobs and the learner named none, so onboarding asks which one. */
  asksJob: boolean;
  exam: NamedExam;
  language: string;
  /**
   * False when the learner gave their own day or books the test, and while their job is unsaid: each
   * has its own day. Then only a stored notice is read.
   */
  lookUpDate: boolean;
  /** In order: research may store a certificate's notice in the language it tests. */
  noticeLanguages: string[];
  today: string;
};

export type StoredExam = {
  blueprintId: string;
  dates: OnboardingExamDate[];
  /** The year the learner named has no sitting left, so `dates` are the next sitting's. */
  pastYear: boolean;
};

export type ExamMatch = { id: string; probability: number };

/** `id` when no model is needed; else the candidates to decide on, each against `request`. */
export type StoredExamSearch = {
  candidates: ExamCandidate[];
  id: string | null;
  request: ExamDescription;
};

export type FoundExam = {
  /** The stored exam the words name, whichever of its jobs, phases or papers they want. */
  examId: string | null;
  lookup: ExamLookup;
  searched: OnboardingExamDate[];
  /** Its notice for the one they named; null while nobody read one, or they didn't say. */
  stored: StoredExam | null;
};

/** The learner waits for the card while this runs: past it, the search stops and the date reads as not known yet. */
const SEARCH_TIMEOUT_MS = 30_000;

export function isNamedExam(goal: UnderstoodGoal): goal is UnderstoodGoal & { examName: string } {
  return goal.kind === "exam" && Boolean(goal.examName);
}

/** Each country runs its own exam by that name, so none is matched until the learner says whose. */
function isUnplacedExam(goal: UnderstoodGoal): boolean {
  return goal.countryDependent && !goal.contentCountry;
}

function toExamLookup({
  goal,
  language,
  today,
  words,
}: {
  goal: UnderstoodGoal & { examName: string };
  language: string;
  today: string;
  words: string;
}): ExamLookup {
  const tested = goal.targetLanguage;
  const asksJob = goal.examTarget === "position" && !goal.targetPosition;

  return {
    asksJob,
    exam: {
      country: goal.contentCountry ?? null,
      examMonth: goal.examMonth,
      examName: goal.examName,
      examYear: goal.examYear,
      institution: goal.institution,
      role: goal.targetPosition,
      words,
    },
    language,
    lookUpDate: !goal.targetDate && goal.examDay !== "booked" && !asksJob,
    noticeLanguages: tested && tested !== language ? [language, tested] : [language],
    today,
  };
}

export function listExamLookups({
  language,
  today,
  understanding,
  words,
}: {
  language: string;
  today: string;
  understanding: GoalUnderstanding;
  words: string;
}): (ExamLookup | null)[] {
  if (understanding.route !== "goals") {
    return [];
  }

  return understanding.goals.map((goal) =>
    isNamedExam(goal) && !isUnplacedExam(goal)
      ? toExamLookup({ goal, language, today, words })
      : null,
  );
}

/** The stored exam a learner names, whichever of its jobs, phases or papers they want. */
export async function searchStoredExam({
  exam: named,
  language,
}: ExamLookup): Promise<StoredExamSearch> {
  const { searchExam } = await import("../../../library/exams/find-exam");

  const { candidates, exam, request } = await searchExam({
    contentCountry: named.country ?? null,
    country: named.country ?? null,
    language,
    name: named.examName,
    ownerId: null,
    searchTerms: named.institution ? [named.institution] : [],
  });

  return { candidates, id: exam?.id ?? null, request };
}

/** What the exam's notice was read for that the learner names: their job, phase or paper. */
export async function searchStoredJob({
  examId,
  lookup: { exam: named, noticeLanguages },
}: {
  examId: string;
  lookup: ExamLookup;
}): Promise<StoredExamSearch> {
  const [{ findExam }, { searchExamJob }] = await Promise.all([
    import("../../../library/exams/find-exam"),
    import("../../../library/exams/find-exam-job"),
  ]);

  const exam = foundRow(await findExam(examId));

  const { candidates, reading, request } = await searchExamJob({
    exam,
    languages: noticeLanguages,
    role: named.role ?? null,
  });

  return { candidates, id: reading?.id ?? null, request };
}

/** One identity decision on one candidate; throws when it fails. */
export async function decideStoredExam({
  candidate,
  request,
}: {
  candidate: ExamCandidate;
  request: ExamDescription;
}): Promise<ExamMatch | null> {
  const { decideExamIdentity } = await import("@zoonk/ai/tasks/research/exam-identity-decision");
  return decideExamIdentity({ candidates: [candidate], request });
}

/** Searches the web only when no stored official day answers it; throws when the search fails. */
export async function searchExamDates({
  lookup,
  stored,
  userId,
}: {
  lookup: ExamLookup;
  stored: StoredExam | null;
  userId: string;
}): Promise<OnboardingExamDate[]> {
  const { exam, language, today } = lookup;

  if (!lookup.lookUpDate || stored?.dates.some((day) => !day.estimated)) {
    return [];
  }

  const { findExamDate } = await import("@zoonk/ai/tasks/goals/find-exam-date");
  const deadline = AbortSignal.timeout(SEARCH_TIMEOUT_MS);

  const search = await findExamDate({
    abortSignal: deadline,
    analytics: { contentScope: "personal", distinctId: userId },
    exam: exam.examName,
    institution: exam.institution ?? null,
    language,
    role: exam.role ?? null,
    today,
    words: exam.words ?? null,
    year: exam.examYear ?? null,
  }).catch((error: unknown) => {
    if (deadline.aborted) {
      return null;
    }

    throw error;
  });

  if (search?.data.status !== "official") {
    return [];
  }

  const { dates, oneDatePerCandidate, source } = search.data;
  const days = assignSittings({ days: dates, oneDatePerCandidate, sittingDays: 1 });

  return days.map((day) => ({ ...day, estimated: false, registrationClosed: false, source }));
}

export function toExamFacts({ lookup, searched, stored }: Omit<FoundExam, "examId">): ExamFacts {
  const blueprintId = stored?.blueprintId ?? null;
  const pastYear = stored?.pastYear ?? false;
  const [first] = searched;

  if (!first) {
    return { blueprintId, dates: stored?.dates ?? [], pastYear, targetDate: null };
  }

  // A conflicting month may be another sitting; preserve the month the learner chose.
  const keptMonth = getKeptMonthStart({
    details: { examMonth: lookup.exam.examMonth, examYear: lookup.exam.examYear },
    noticeDay: first.date,
    today: lookup.today,
  });

  const targetDate = keptMonth || hasSeveralSittings(searched) ? null : first.date;

  return { blueprintId, dates: searched, pastYear, targetDate };
}
