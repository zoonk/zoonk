import "server-only";
import { findExamDate } from "@zoonk/ai/tasks/goals/find-exam-date";
import { type GoalUnderstanding, type UnderstoodGoal } from "@zoonk/ai/tasks/goals/understand-goal";
import {
  type ExamDescription,
  decideExamIdentity,
} from "@zoonk/ai/tasks/research/exam-identity-decision";
import { type ExamBlueprint, prisma } from "@zoonk/db";
import { type EditionExamDay, getExamEditionDays } from "../../../exams/_utils/exam-edition-days";
import { getKeptMonthStart } from "../../../exams/kept-month";
import { examEditionSchema } from "../../../library/exams/blueprint-contract";
import { searchSameExam } from "../../../library/exams/find-same-exam";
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
  exam: NamedExam;
  language: string;
  /** False when the learner gave their own day or books the test: then only the stored notice is read. */
  lookUpDate: boolean;
  noticeLanguages: string[];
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

async function withSources(days: EditionExamDay[]): Promise<OnboardingExamDate[]> {
  const sources = await prisma.source.findMany({
    select: { id: true, title: true, url: true },
    where: { id: { in: days.map((day) => day.citation.sourceId) }, visibility: "public" },
  });

  return days.map((day) => {
    const source = sources.find((item) => item.id === day.citation.sourceId);

    return {
      date: day.date,
      estimated: false,
      label: day.label,
      registrationClosed: day.registrationClosed,
      source: source?.url ? { title: source.title, url: source.url } : null,
    };
  });
}

/** Reuses official dates only for the matching edition; otherwise estimates timing within the learner's requested month. */
async function findEditionDates({
  edition,
  examMonth,
  examYear,
  today,
}: {
  edition: unknown;
  examMonth: number | null;
  examYear: number | null;
  today: string;
}): Promise<OnboardingExamDate[]> {
  const { days, estimated } = getExamEditionDays({
    edition: examEditionSchema.safeParse(edition).data ?? null,
    examMonth,
    examYear,
    from: today,
  });

  const ahead = days.filter((day) => day.date >= today);

  return estimated
    ? ahead.map((day) => ({
        date: day.date,
        estimated: true,
        label: day.label,
        registrationClosed: false,
        source: null,
      }))
    : withSources(ahead);
}

/** A year whose exam is already over can't be the one the learner sits, so the next sitting stands in. */
async function findStoredDates(edition: {
  edition: unknown;
  examMonth: number | null;
  examYear: number | null;
  today: string;
}): Promise<Pick<StoredExam, "dates" | "pastYear">> {
  const dates = await findEditionDates(edition);

  if (dates.length > 0 || edition.examYear === null) {
    return { dates, pastYear: false };
  }

  const next = await findEditionDates({ ...edition, examMonth: null, examYear: null });
  return { dates: next, pastYear: next.length > 0 };
}

export async function readStoredExam({
  blueprint,
  lookup: { exam, today },
}: {
  blueprint: Pick<ExamBlueprint, "edition" | "id">;
  lookup: ExamLookup;
}): Promise<StoredExam> {
  const found = await findStoredDates({
    edition: blueprint.edition,
    examMonth: exam.examMonth ?? null,
    examYear: exam.examYear ?? null,
    today,
  });

  return { blueprintId: blueprint.id, ...found };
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

  const search = await searchSameExam({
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
export function decideStoredExam({
  candidate,
  request,
}: {
  candidate: ExamCandidate;
  request: ExamDescription;
}): Promise<ExamMatch | null> {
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
    (await prisma.examBlueprint.findUnique({
      select: { edition: true, id: true },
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

  const { dates, source } = search.data;
  return dates.map((day) => ({ ...day, estimated: false, registrationClosed: false, source }));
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

  return { blueprintId, dates: searched, pastYear, targetDate: keptMonth ? null : first.date };
}
