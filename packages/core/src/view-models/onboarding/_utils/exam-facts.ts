import "server-only";
import { type GoalUnderstanding, type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import { type ExamDescription } from "@zoonk/ai/tasks/research/exam-identity-decision";
import { db } from "@zoonk/db";
import { assignSittings, hasSeveralSittings } from "../../../exams/_utils/exam-sittings";
import { getKeptMonthStart } from "../../../exams/kept-month";
import { type OnboardingExamDate } from "../onboarding-contract";
import { readStoredExam } from "./worded-exam";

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
  exam: NamedExam;
  language: string;
  /** False when the learner gave their own day or books the test: then only the stored notice is read. */
  lookUpDate: boolean;
  noticeLanguages: string[];
  testedLanguage?: string | null;
  today: string;
};

export type StoredExam = {
  blueprintId: string;
  dates: OnboardingExamDate[];
  /** The year the learner named has no sitting left, so `dates` are the next sitting's. */
  pastYear: boolean;
};

export type ExamCandidate = ExamDescription & { id: string };

export type ExamMatch = { id: string; probability: number };

export type StoredExamSearch =
  | { stored: StoredExam | null; status: "settled" }
  | { candidates: ExamCandidate[]; request: ExamDescription; status: "undecided" };

export type FoundExam = {
  lookup: ExamLookup;
  searched: OnboardingExamDate[];
  stored: StoredExam | null;
};

/** The learner waits for the card while this runs: past it, the search stops and the date reads as not known yet. */
const SEARCH_TIMEOUT_MS = 30_000;

export function isNamedExam(goal: UnderstoodGoal): goal is UnderstoodGoal & { examName: string } {
  return goal.kind === "exam" && Boolean(goal.examName);
}

/**
 * Each country runs its own exam by that name, and each job of a selection has its own, so none is
 * matched until the learner says whose and for which job.
 */
function isUnplacedExam(goal: UnderstoodGoal): boolean {
  return (
    (goal.countryDependent && !goal.contentCountry) ||
    (goal.examTarget === "position" && !goal.targetPosition)
  );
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

  return {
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
    lookUpDate: !goal.targetDate && goal.examDay !== "booked",
    // Research may store a certificate's notice in the language it tests.
    noticeLanguages: tested && tested !== language ? [language, tested] : [language],
    testedLanguage: tested,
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

/** The stored notice in one language when no model call is needed, or the candidates to decide on. */
export async function searchStoredExam({
  language,
  lookup,
}: {
  language: string;
  lookup: ExamLookup;
}): Promise<StoredExamSearch> {
  const { exam } = lookup;

  const { searchSameExam } = await import("../../../library/exams/find-same-exam");

  const search = await searchSameExam({
    acrossLanguages: !lookup.testedLanguage,
    contentCountry: exam.country ?? null,
    request: {
      board: null,
      country: exam.country ?? null,
      language,
      name: exam.examName,
      ownerId: null,
      role: exam.role ?? null,
    },
    searchTerms: [exam.institution, exam.role].filter((term) => typeof term === "string"),
  });

  if (search.status === "undecided") {
    return {
      candidates: search.candidates.map(({ board, country, id, name, role }) => ({
        board,
        country,
        id,
        name,
        role,
      })),
      request: search.request,
      status: "undecided",
    };
  }

  const stored =
    search.blueprint && (await readStoredExam({ blueprint: search.blueprint, lookup }));

  return { status: "settled", stored };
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

export async function readMatchedExam({
  lookup,
  matches,
}: {
  lookup: ExamLookup;
  matches: (ExamMatch | null)[];
}): Promise<StoredExam | null> {
  const [best] = matches
    .filter((match) => match !== null)
    .toSorted((first, second) => second.probability - first.probability);

  const blueprint =
    best &&
    (await db.query.examBlueprints.findFirst({
      columns: { edition: true, id: true, language: true, structure: true },
      where: { id: best.id },
    }));

  return blueprint ? readStoredExam({ blueprint, lookup }) : null;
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

export function toExamFacts({ lookup, searched, stored }: FoundExam): ExamFacts {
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
