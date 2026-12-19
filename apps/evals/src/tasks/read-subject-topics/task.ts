import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { normalizeString } from "@zoonk/utils/string";
import {
  type SubjectTopicsEvalInput,
  type SubjectTopicsEvalOutput,
  generateSubjectTopics,
} from "./generate";
import { TEST_CASES } from "./test-cases";

/**
 * Words some topic holds, without accents and in lowercase. `present`: the subject's own; `absent`:
 * another subject's, or items run together; `headings`: its own headings; `minTopics`: the fewest
 * distinct topics a whole copy has; `maxTopics`: the most, past which items' sentences were split.
 */
export type SubjectTopicsExpected = {
  absent: string[];
  headings?: string[];
  maxTopics?: number;
  minTopics: number;
  present: string[];
};

const MIN_SCORE = 2;
const SCORE_RANGE = 8;
const FACT_WEIGHT = 0.8;
const STATED_WEIGHT = 0.2;

function parseOutput(output: string): SubjectTopicsEvalOutput | null {
  try {
    return JSON.parse(output) as SubjectTopicsEvalOutput;
  } catch {
    return null;
  }
}

function anyMatches({ items, pattern }: { items: readonly string[]; pattern: string }) {
  return items.some((item) => normalizeString(item).includes(pattern));
}

const scoreTopics: TaskScorer<SubjectTopicsExpected> = ({ output, testCase }) => {
  const parsed = parseOutput(output);
  const expected = testCase.expected;

  if (!parsed?.topics || !expected) {
    return createFixedScore({ conclusion: "Invalid output", score: MIN_SCORE });
  }

  const headings = parsed.topicHeadings.map((heading) => heading.name);

  const missing = expected.present.filter(
    (pattern) => !anyMatches({ items: parsed.topics, pattern }),
  );

  const wrong = expected.absent.filter((pattern) => anyMatches({ items: parsed.topics, pattern }));

  const missingHeadings = (expected.headings ?? []).filter(
    (pattern) => !anyMatches({ items: headings, pattern }),
  );

  const distinct = new Set(parsed.topics.map((topic) => normalizeString(topic))).size;
  const isWhole = distinct >= expected.minTopics;
  const isUnsplit = expected.maxTopics === undefined || distinct <= expected.maxTopics;

  const facts =
    expected.present.length +
    expected.absent.length +
    (expected.headings?.length ?? 0) +
    (expected.maxTopics === undefined ? 1 : 2);

  const kept =
    facts -
    missing.length -
    wrong.length -
    missingHeadings.length -
    (isWhole ? 0 : 1) -
    (isUnsplit ? 0 : 1);

  const range =
    expected.maxTopics === undefined
      ? `at least ${expected.minTopics}`
      : `${expected.minTopics} to ${expected.maxTopics}`;

  const { found, total } = parsed.topicCheck;
  const statedShare = total === 0 ? 0 : found / total;

  const conclusion = [
    `Facts ${kept}/${facts}`,
    `${distinct} distinct topics (${range} expected)`,
    `topics found in the documents ${found}/${total}`,
    missing.length > 0 ? `missing: ${missing.join("; ")}` : "",
    wrong.length > 0 ? `another subject's: ${wrong.join("; ")}` : "",
    missingHeadings.length > 0 ? `missing headings: ${missingHeadings.join("; ")}` : "",
  ]
    .filter(Boolean)
    .join(". ");

  return createFixedScore({
    conclusion,
    score: MIN_SCORE + SCORE_RANGE * (FACT_WEIGHT * (kept / facts) + STATED_WEIGHT * statedShare),
  });
};

export const readSubjectTopicsTask: Task<
  SubjectTopicsEvalInput,
  SubjectTopicsEvalOutput,
  SubjectTopicsExpected
> = {
  description:
    "Copy one subject's whole syllabus from an exam's documents, word for word, without another subject's topics",
  generate: generateSubjectTopics,
  id: "read-subject-topics",
  name: "Read subject topics",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code stores each subject's topics in the blueprint, which planning and lessons use",
    reason: "A topic left out is lost to every learner of the exam",
    waits:
      "A learner waits on a new exam, after the blueprint reading; refreshes run in the background",
  },
  score: scoreTopics,
  testCases: TEST_CASES,
};
