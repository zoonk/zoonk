import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import {
  type LessonGuideline,
  type LessonLaw,
  toArticleNumber,
} from "@zoonk/ai/tasks/lesson-laws/lesson-laws";
import { normalizeString } from "@zoonk/utils/string";

type ExpectedLaw = {
  nameIncludes: string[];
  country: string;
  language: string;
  domains: string[];
  /** How many of `domains` it should list, where a country has several official publishers. */
  minDomains?: number;
  /** One of them among the law's article hints. */
  articles: string[];
};

type ExpectedGuideline = {
  /** Any of these names the body, such as its acronym or its full name. */
  publisherIncludes: string[];
  nameIncludes: string[];
  language: string;
  domains: string[];
};

/**
 * No `laws` expects none. `guidelines` is checked only when given, and empty expects none.
 * `forbidden` words (an exam's or a learner's employer's name) appear in no field.
 */
export type LessonLawsExpected = {
  laws: ExpectedLaw[];
  guidelines?: ExpectedGuideline[];
  forbidden?: string[];
};

type LessonSourcesOutput = { guidelines: LessonGuideline[]; laws: LessonLaw[] };

type Check = { label: string; passed: boolean };

const MIN_SCORE = 6;
const SCORE_RANGE = 4;

function parseOutput(output: string): LessonSourcesOutput | null {
  try {
    const parsed = JSON.parse(output) as Partial<LessonSourcesOutput>;
    return parsed.laws ? { guidelines: parsed.guidelines ?? [], laws: parsed.laws } : null;
  } catch {
    return null;
  }
}

function includesAny({ value, words }: { value: string; words: string[] }): boolean {
  return words.some((word) => normalizeString(value).includes(normalizeString(word)));
}

function normalizeArticle(article: string): string {
  return normalizeString(toArticleNumber(article));
}

function checkLaw({ expected, laws }: { expected: ExpectedLaw; laws: LessonLaw[] }): Check[] {
  const law = laws.find((candidate) =>
    includesAny({ value: candidate.name, words: expected.nameIncludes }),
  );

  const label = expected.nameIncludes[0] ?? "law";

  if (!law) {
    return [{ label: `${label} named`, passed: false }];
  }

  const articles = new Set(law.articles.map((article) => normalizeArticle(article)));

  const officialDomains = law.officialDomains.filter((domain) =>
    includesAny({ value: domain, words: expected.domains }),
  );

  return [
    { label: `${label} named`, passed: true },
    { label: `${label} country`, passed: law.country === expected.country },
    { label: `${label} language`, passed: law.language === expected.language },
    { label: `${label} official domain`, passed: officialDomains.length > 0 },
    ...(expected.minDomains
      ? [
          {
            label: `${label} official domains`,
            passed: new Set(officialDomains).size >= expected.minDomains,
          },
        ]
      : []),
    {
      label: `${label} article`,
      passed: expected.articles.some((article) => articles.has(normalizeArticle(article))),
    },
  ];
}

const YEAR = /\b(?:19|20)\d{2}\b/u;

function checkGuideline({
  expected,
  guidelines,
}: {
  expected: ExpectedGuideline;
  guidelines: LessonGuideline[];
}): Check[] {
  const guideline = guidelines.find(
    (candidate) =>
      includesAny({ value: candidate.publisher, words: expected.publisherIncludes }) &&
      includesAny({ value: candidate.name, words: expected.nameIncludes }),
  );

  const label = `${expected.publisherIncludes[0] ?? "guideline"} guideline`;

  if (!guideline) {
    return [{ label: `${label} named`, passed: false }];
  }

  return [
    { label: `${label} named`, passed: true },
    { label: `${label} language`, passed: guideline.language === expected.language },
    {
      label: `${label} official domain`,
      passed: guideline.officialDomains.some((domain) =>
        includesAny({ value: domain, words: expected.domains }),
      ),
    },
    { label: `${label} passage terms`, passed: guideline.passageTerms.length > 0 },
  ];
}

function checkGuidelines({
  expected,
  guidelines,
}: {
  expected: ExpectedGuideline[] | undefined;
  guidelines: LessonGuideline[];
}): Check[] {
  if (!expected) {
    return [];
  }

  if (expected.length === 0) {
    return [{ label: "no guidelines", passed: guidelines.length === 0 }];
  }

  return [
    ...expected.flatMap((guideline) => checkGuideline({ expected: guideline, guidelines })),
    {
      label: "no edition year",
      passed: guidelines.every((guideline) => !YEAR.test(JSON.stringify(guideline))),
    },
  ];
}

function listChecks({
  expected,
  output,
}: {
  expected: LessonLawsExpected;
  output: LessonSourcesOutput;
}) {
  const { guidelines, laws } = output;
  const text = JSON.stringify(output);
  const forbidden = expected.forbidden ?? [];

  return [
    ...(expected.laws.length === 0 ? [{ label: "no laws", passed: laws.length === 0 }] : []),
    ...expected.laws.flatMap((law) => checkLaw({ expected: law, laws })),
    ...checkGuidelines({ expected: expected.guidelines, guidelines }),
    ...forbidden.map((word) => ({
      label: `no "${word}"`,
      passed: !includesAny({ value: text, words: [word] }),
    })),
  ];
}

export const scoreLessonLaws: TaskScorer<LessonLawsExpected> = ({ output, testCase }) => {
  const parsed = parseOutput(output);

  if (!parsed || !testCase.expected) {
    return createFixedScore({ conclusion: "No laws", score: MIN_SCORE });
  }

  const checks = listChecks({ expected: testCase.expected, output: parsed });
  const failed = checks.filter((check) => !check.passed).map((check) => check.label);
  const passed = checks.length - failed.length;

  return createFixedScore({
    conclusion: failed.length === 0 ? "None" : `Wrong: ${failed.join(", ")}`,
    score: MIN_SCORE + (SCORE_RANGE * passed) / checks.length,
  });
};
