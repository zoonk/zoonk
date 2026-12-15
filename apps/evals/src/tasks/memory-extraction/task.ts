import { createFixedScore } from "@/lib/score";
import { type Task, type TaskScorer } from "@/lib/types";
import { TASK_WAITS } from "@zoonk/ai/task-waits";
import {
  type MemoryExtractionParams,
  type MemoryExtractionSchema,
  extractMemoryFacts,
} from "@zoonk/ai/tasks/memory/memory-extraction";
import { normalizeString } from "@zoonk/utils/string";
import { z } from "zod";
import { type ExpectedFact, type MemoryExtractionExpected, TEST_CASES } from "./test-cases";

const MIN_SCORE = 6;
const SCORE_RANGE = 4;

const outputSchema = z.object({
  facts: z.array(
    z.object({
      category: z.string(),
      evidence: z.string(),
      expiresOn: z.string().nullable(),
      intent: z.string(),
      statement: z.string(),
    }),
  ),
});

type OutputFact = z.infer<typeof outputSchema>["facts"][number];

function getFacts(output: string): OutputFact[] | null {
  try {
    const parsed = outputSchema.safeParse(JSON.parse(output));
    return parsed.success ? parsed.data.facts : null;
  } catch {
    return null;
  }
}

function containsAny(text: string, keywords: readonly string[]): boolean {
  const normalized = normalizeString(text);
  return keywords.some((keyword) => normalized.includes(normalizeString(keyword)));
}

/** Whole words, so "October 2" doesn't pass for "October 29". */
function toWords(text: string): string {
  return ` ${normalizeString(text).replaceAll(/[^\p{L}\d]+/gu, " ")} `;
}

function namesAnyDate(text: string, dates: readonly string[]): boolean {
  const words = toWords(text);
  return dates.some((date) => words.includes(toWords(date)));
}

function matchesExpected(fact: OutputFact, expected: ExpectedFact): boolean {
  return (
    expected.categories.some((category) => category === fact.category) &&
    containsAny(fact.statement, expected.keywords) &&
    (!expected.dates || namesAnyDate(fact.statement, expected.dates)) &&
    fact.intent === (expected.intent ?? "remember") &&
    (!expected.expiresOn || expected.expiresOn.includes(fact.expiresOn ?? "")) &&
    (!expected.evidence || containsAny(fact.evidence, expected.evidence))
  );
}

function describeExpected(expected: ExpectedFact): string {
  const dates = expected.dates ? ` dated ${expected.dates.join("/")}` : "";
  return `${expected.intent ?? "remember"} ${expected.categories.join("/")} fact with ${expected.keywords.join("/")}${dates}`;
}

function checkFacts({
  expected,
  facts,
}: {
  expected: MemoryExtractionExpected;
  facts: OutputFact[];
}): { passed: number; problems: string[]; total: number } {
  const missing = expected.facts.filter(
    (fact) => !facts.some((item) => matchesExpected(item, fact)),
  );

  const forbidden = facts.filter(
    (fact) => fact.intent === "remember" && containsAny(fact.statement, expected.forbidden ?? []),
  );

  const tooMany = facts.length > expected.maxFacts;

  const problems = [
    ...missing.map((fact) => `Missing a ${describeExpected(fact)}.`),
    ...forbidden.map((fact) => `Kept "${fact.statement}", which shouldn't be a fact.`),
    tooMany && `Returned ${facts.length} facts; at most ${expected.maxFacts} fit.`,
  ].filter((problem): problem is string => Boolean(problem));

  const total = expected.facts.length + 2;
  const passed = total - missing.length - (forbidden.length > 0 ? 1 : 0) - (tooMany ? 1 : 0);

  return { passed, problems, total };
}

const scoreMemoryExtraction: TaskScorer<MemoryExtractionExpected> = ({ output, testCase }) => {
  const facts = getFacts(output);
  const expected = testCase.expected;

  if (!facts || !expected) {
    return createFixedScore({ conclusion: "Output had no facts array.", score: MIN_SCORE });
  }

  const { passed, problems, total } = checkFacts({ expected, facts });
  const score = MIN_SCORE + (SCORE_RANGE * passed) / total;

  return createFixedScore({ conclusion: problems.join(" ") || "None", score });
};

export const memoryExtractionTask: Task<
  MemoryExtractionParams,
  MemoryExtractionSchema,
  MemoryExtractionExpected
> = {
  description: "Pick out lasting facts about a learner from onboarding answers, a chat or a call",
  generate: (input) => extractMemoryFacts({ ...input, wait: TASK_WAITS["memory-extraction"] }),
  id: "memory-extraction",
  name: "Memory extraction",
  priorities: {
    distribution: "private",
    first: "cost",
    reads: "Code: candidate facts go to the gate and the store",
    reason: "Prefer the cheapest model that captures the same lasting facts",
    waits:
      "Compare at the tutor stream’s standard tier. Onboarding and call follow-ups can wait for flex.",
  },
  score: scoreMemoryExtraction,
  testCases: TEST_CASES,
};
