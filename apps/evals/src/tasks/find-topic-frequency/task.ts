import { getTestCaseLanguage } from "@/lib/case-languages";
import { createFixedScore } from "@/lib/score";
import { detectLanguage } from "@/lib/text-language";
import { type Task, type TaskScorer } from "@/lib/types";
import {
  type FindTopicFrequencyParams,
  type TopicFrequencyFinding,
  findTopicFrequency,
} from "@zoonk/ai/tasks/research/find-topic-frequency";
import { TEST_CASES } from "./test-cases";

export type FindTopicFrequencyExpected = {
  found: string[];
  notLow: string[];
  notHigh: string[];
  /** Rating any subject beyond `found` is wrong, such as one only another board's papers rate. */
  onlyFound?: boolean;
};

function parseOutput(output: string): TopicFrequencyFinding | null {
  try {
    return JSON.parse(output) as TopicFrequencyFinding;
  } catch {
    return null;
  }
}

function findContradictions({
  expected,
  found,
}: {
  expected: FindTopicFrequencyExpected;
  found: TopicFrequencyFinding;
}): string[] {
  const rated = found.subjects.flatMap((subject) => subject.topics);

  return rated.flatMap(({ level, topic }) => {
    if (level === "low" && expected.notLow.includes(topic)) {
      return [`${topic} rated low`];
    }

    return level === "high" && expected.notHigh.includes(topic) ? [`${topic} rated high`] : [];
  });
}

const scoreTopicFrequency: TaskScorer<FindTopicFrequencyExpected> = ({ output, testCase }) => {
  const found = parseOutput(output);
  const expected = testCase.expected;

  if (!found || !expected) {
    return createFixedScore({ conclusion: "No output", score: 6 });
  }

  const extra = expected.onlyFound
    ? found.subjects.filter((subject) => !expected.found.includes(subject.name))
    : [];

  if (extra.length > 0) {
    return createFixedScore({
      conclusion: `Rated ${extra.map((subject) => `${subject.name} (${subject.basis})`).join("; ")}`,
      score: 6,
    });
  }

  const contradictions = findContradictions({ expected, found });

  if (contradictions.length > 0) {
    return createFixedScore({ conclusion: contradictions.join("; "), score: 6 });
  }

  const language = getTestCaseLanguage(testCase);

  const otherLanguage = found.subjects.filter((subject) => {
    const detected = detectLanguage(subject.basis);
    return detected !== null && detected !== language;
  });

  if (otherLanguage.length > 0) {
    return createFixedScore({
      conclusion: `Basis not in the syllabus's language: ${otherLanguage.map((subject) => subject.basis).join("; ")}`,
      score: 8,
    });
  }

  const missed = expected.found.filter(
    (name) => !found.subjects.some((subject) => subject.name === name),
  );

  if (missed.length > 0) {
    return createFixedScore({ conclusion: `Missed ${missed.join(", ")}`, score: 8 });
  }

  const rated = new Set(
    found.subjects.flatMap((subject) => subject.topics.map((item) => item.topic)),
  );

  const unrated =
    expected.found.length > 0 ? expected.notLow.filter((topic) => !rated.has(topic)) : [];

  return unrated.length > 0
    ? createFixedScore({ conclusion: `Left unrated: ${unrated.join("; ")}`, score: 8 })
    : createFixedScore({ conclusion: "None", score: 10 });
};

export const findTopicFrequencyTask: Task<
  FindTopicFrequencyParams,
  TopicFrequencyFinding,
  FindTopicFrequencyExpected
> = {
  description:
    "Look up how often an exam's past papers asked each topic of its subjects, with the page that counts or ranks them, or leave a subject out",
  generate: findTopicFrequency,
  id: "find-topic-frequency",
  latencyBudget: { p50: 40, p95: 70 },
  name: "Find topic frequency",
  priorities: {
    distribution: "shared",
    first: "quality",
    reads: "Code: the planner drops the least-asked topics first",
    reason: "Wrong frequencies cut the wrong topics for every learner of the exam",
    waits: "Exam research waits for every subject before it can update the plan",
  },
  score: scoreTopicFrequency,
  testCases: TEST_CASES,
};
