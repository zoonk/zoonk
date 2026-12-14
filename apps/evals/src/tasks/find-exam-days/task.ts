import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ExamDaysFinding,
  type ExamDaysStatus,
  type FindExamDaysParams,
  findExamDays,
} from "@zoonk/ai/tasks/research/find-exam-days";
import { quotesExamDay, toStatedExamDays } from "@zoonk/core/library/exams/exam-days-check";
import { PermanentDocumentError, fetchDocument } from "@zoonk/core/library/sources/fetch-document";
import { parseDocument } from "@zoonk/core/library/sources/parse-document";
import { readExamDocument } from "@zoonk/core/library/sources/read-page";
import { safeAsync } from "@zoonk/utils/error";
import { TEST_CASES } from "./test-cases";

export type FindExamDaysInput = Omit<FindExamDaysParams, "readPage">;

export type FindExamDaysExpected = {
  /** The months (YYYY-MM) the first day may fall in, when the case knows them. */
  firstMonths?: string[];
  officialDays?: string[];
  officialDomains: string[];
  /** Whether a candidate sits one of the days found (each a whole exam) or every one of them. */
  oneDatePerCandidate?: boolean;
  statuses: (ExamDaysStatus | "unknown")[];
};

function parseOutput(output: string): ExamDaysFinding | null {
  try {
    return JSON.parse(output) as ExamDaysFinding;
  } catch {
    return null;
  }
}

function isOnDomain({ domains, url }: { domains: string[]; url: string }): boolean {
  const hostname = URL.canParse(url) ? new URL(url).hostname.replace(/^www\./u, "") : "";
  return domains.some((domain) => hostname === domain || hostname.endsWith(`.${domain}`));
}

function checkOfficialDays({
  days,
  expected,
}: {
  days: readonly { date: string }[];
  expected: FindExamDaysExpected;
}): string | null {
  const actual = days
    .map((day) => day.date)
    .toSorted()
    .join(", ");

  const wanted = expected.officialDays?.join(", ");
  return wanted && actual !== wanted ? `Official dates ${actual} instead of ${wanted}` : null;
}

type SourceReading =
  | { kind: "read"; text: string; url: string }
  | { kind: "missing" }
  | { kind: "unreadable" }
  | { kind: "unreachable" };

/**
 * The document as the app stores it: its text (empty when it has none, such as a scan) and the
 * address the download ended at. A page the site refuses for good is missing, and one the app
 * can't parse is unreadable, as production finds them; one this machine can't reach (some
 * governments' sites refuse foreign addresses) is unreachable, so unverified.
 */
async function readSource(url: string): Promise<SourceReading> {
  const { data: fetched, error } = await safeAsync(() => fetchDocument(url));

  if (error) {
    return error instanceof PermanentDocumentError ? { kind: "missing" } : { kind: "unreachable" };
  }

  const { data: parsed } = await safeAsync(() =>
    parseDocument({
      bytes: fetched.bytes,
      charset: fetched.charset,
      contentType: fetched.contentType,
      topic: "exam",
    }),
  );

  return parsed
    ? { kind: "read", text: parsed.text ?? "", url: fetched.url }
    : { kind: "unreadable" };
}

/** Stands for a document this machine can't download, whose quotes go unchecked here. */
const UNVERIFIED = "unverified";

/** Why the recorder would refuse the finding, `UNVERIFIED`, or null when it stores the days. */
async function findStoredProblem({
  expected,
  found,
  language,
  today,
  year,
}: {
  expected: FindExamDaysExpected;
  found: Exclude<ExamDaysFinding, { status: "unknown" }>;
  language: string;
  today: string;
  year: number | null;
}): Promise<string | null> {
  const source = await readSource(found.source.url);

  if (source.kind === "unreachable") {
    return UNVERIFIED;
  }

  if (source.kind === "missing") {
    return `${found.source.url} can't be downloaded`;
  }

  if (source.kind === "unreadable") {
    return `The app can't read ${found.source.url}`;
  }

  if (!isOnDomain({ domains: expected.officialDomains, url: source.url })) {
    return `${found.source.url} leads to ${source.url}`;
  }

  const stated = toStatedExamDays({
    edition: { year },
    finding: found,
    language,
    now: new Date(`${today}T12:00:00.000Z`),
    sourceId: "eval",
    text: source.text,
  });

  if (!stated) {
    return `The app's own download of ${found.source.url} doesn't state the days as quoted`;
  }

  return expected.statuses.includes(stated.status)
    ? checkOfficialDays({ days: stated.days, expected })
    : `The app stores it as ${stated.status} instead of ${expected.statuses.join(" or ")}`;
}

function findProblems({
  expected,
  found,
  language,
  today,
  year,
}: {
  expected: FindExamDaysExpected;
  found: Exclude<ExamDaysFinding, { status: "unknown" }>;
  language: string;
  today: string;
  year: number | null;
}): string[] {
  const first = found.dates[0]?.date ?? "";
  const isPast = found.dates.every((day) => day.date < today);

  return [
    !isOnDomain({ domains: expected.officialDomains, url: found.source.url }) &&
      `source ${found.source.url}`,
    found.status === "official" && checkOfficialDays({ days: found.dates, expected }),
    expected.firstMonths &&
      !expected.firstMonths.some((month) => first.startsWith(month)) &&
      `first day ${first}`,
    found.status === "lastSitting" && !isPast && `last sitting ahead (${first})`,
    expected.oneDatePerCandidate !== undefined &&
      found.dates.length > 1 &&
      found.oneDatePerCandidate !== expected.oneDatePerCandidate &&
      `one date per candidate ${String(found.oneDatePerCandidate)}`,
    found.dates.some((day) => !quotesExamDay({ date: day.date, language, passage: day.passage })) &&
      "a quote doesn't state its day",
    found.status === "official" &&
      year !== null &&
      !first.startsWith(String(year)) &&
      `official day ${first} outside ${year}`,
  ].filter((problem) => typeof problem === "string");
}

const scoreExamDays: TaskScorer<FindExamDaysExpected> = async ({ output, testCase }) => {
  const found = parseOutput(output);
  const { expected, userInput } = testCase;
  const language = typeof userInput.language === "string" ? userInput.language : "en";
  const today = typeof userInput.today === "string" ? userInput.today : "";
  const year = typeof userInput.year === "number" ? userInput.year : null;

  if (!found || !expected) {
    return createFixedScore({ conclusion: "No output", score: 6 });
  }

  if (!expected.statuses.includes(found.status)) {
    return createFixedScore({
      conclusion: `Said ${found.status} instead of ${expected.statuses.join(" or ")}`,
      score: found.status === "official" ? 3 : 7,
    });
  }

  if (found.status === "unknown") {
    return createFixedScore({ conclusion: "None", score: 10 });
  }

  const problems = findProblems({ expected, found, language, today, year });

  if (problems.length > 0) {
    return createFixedScore({ conclusion: problems.join("; "), score: 6 });
  }

  const storedProblem = await findStoredProblem({ expected, found, language, today, year });

  if (storedProblem === UNVERIFIED) {
    return createFixedScore({
      conclusion: `None, but ${found.source.url} couldn't be downloaded here`,
      score: 10,
    });
  }

  return storedProblem
    ? createFixedScore({ conclusion: storedProblem, score: 6 })
    : createFixedScore({ conclusion: "None", score: 10 });
};

export const findExamDaysTask: Task<FindExamDaysInput, ExamDaysFinding, FindExamDaysExpected> = {
  description:
    "Find the exam days an official document states for a shared exam: the edition's own, a draft of them, or the last sitting's to estimate from",
  generate: (input) => findExamDays({ ...input, readPage: readExamDocument }),
  id: "find-exam-days",
  latencyBudget: { p50: 30, p95: 60 },
  name: "Find exam days",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Core paces every learner's plan for the exam from the days it records",
    reason: "A wrong day paces many learners for the wrong date; it runs once a week per exam",
    waits: "Nobody waits: research and the weekly check run it",
  },
  score: scoreExamDays,
  testCases: TEST_CASES,
};
