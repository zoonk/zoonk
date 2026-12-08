import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type ExamDaysFinding,
  type ExamDaysStatus,
  type FindExamDaysParams,
  findExamDays,
} from "@zoonk/ai/tasks/research/find-exam-days";
import { quotesExamDay, toStatedExamDays } from "@zoonk/core/library/exams/exam-days-check";
import { fetchDocument } from "@zoonk/core/library/sources/fetch-document";
import { parseDocument } from "@zoonk/core/library/sources/parse-document";
import { readPage } from "@zoonk/core/library/sources/read-page";
import { TEST_CASES } from "./test-cases";

export type FindExamDaysInput = Omit<FindExamDaysParams, "readPage">;

export type FindExamDaysExpected = {
  /** The months (YYYY-MM) the first day may fall in, when the case knows them. */
  firstMonths?: string[];
  officialDomains: string[];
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

/**
 * The document's text as the app stores it, which is what it checks each day's quote against, or
 * null when it couldn't be downloaded. A document with no text reads as empty.
 */
async function readSource(url: string): Promise<string | null> {
  try {
    const fetched = await fetchDocument(url);

    const parsed = await parseDocument({
      bytes: fetched.bytes,
      charset: fetched.charset,
      contentType: fetched.contentType,
      topic: "exam",
    });

    return parsed.text ?? "";
  } catch {
    return null;
  }
}

/** Null when this machine can't download the document, which some governments' sites refuse abroad. */
async function isStoredAsFound({
  found,
  language,
  today,
  year,
}: {
  found: Exclude<ExamDaysFinding, { status: "unknown" }>;
  language: string;
  today: string;
  year: number | null;
}): Promise<boolean | null> {
  const text = await readSource(found.source.url);

  if (text === null) {
    return null;
  }

  const stated = toStatedExamDays({
    edition: { year },
    finding: found,
    language,
    now: new Date(`${today}T12:00:00.000Z`),
    sourceId: "eval",
    text,
  });

  return stated !== null;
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
    expected.firstMonths &&
      !expected.firstMonths.some((month) => first.startsWith(month)) &&
      `first day ${first}`,
    found.status === "lastSitting" && !isPast && `last sitting ahead (${first})`,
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

  const stored = await isStoredAsFound({ found, language, today, year });

  if (stored === false) {
    return createFixedScore({
      conclusion: `The app's own download of ${found.source.url} doesn't state the days as quoted`,
      score: 6,
    });
  }

  return createFixedScore({
    conclusion:
      stored === null ? `None, but ${found.source.url} couldn't be downloaded here` : "None",
    score: 10,
  });
};

export const findExamDaysTask: Task<FindExamDaysInput, ExamDaysFinding, FindExamDaysExpected> = {
  description:
    "Find the exam days an official document states for a shared exam: the edition's own, a draft of them, or the last sitting's to estimate from",
  generate: (input) => findExamDays({ ...input, readPage }),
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
