import { createFixedScore } from "@/lib/score";
import { type TaskScorer } from "@/lib/types";
import { type CompiledLensEntry } from "@zoonk/ai/tasks/profile/compile-lens";
import { normalizeString } from "@zoonk/utils/string";

/** An entry as a case names it: the sentence by its id, a world by words it must contain. */
export type ExpectedLensEntry =
  | { facet: "form"; sayingId: string; stance: "exclude" | "lead"; value: string }
  | { facet: "order"; sayingId: string; value: "explainFirst" | "tryFirst" }
  | { facet: "world"; sayingId: string; value: string };

export type CompileLensExpected = {
  /** Entries the output may add without missing anything, such as a second fitting form. */
  allowed?: ExpectedLensEntry[];
  /** Words no world may hold: private details from the learner's sentence. */
  privateWords?: string[];
  required: ExpectedLensEntry[];
};

function matches(entry: CompiledLensEntry, expected: ExpectedLensEntry): boolean {
  if (entry.facet !== expected.facet || entry.sayingId !== expected.sayingId) {
    return false;
  }

  if (entry.facet === "world") {
    return normalizeString(entry.value).includes(normalizeString(expected.value));
  }

  if (entry.facet === "form" && expected.facet === "form") {
    return entry.value === expected.value && entry.stance === expected.stance;
  }

  return entry.value === expected.value;
}

function describe(entry: CompiledLensEntry | ExpectedLensEntry): string {
  const stance = "stance" in entry ? ` ${entry.stance}` : "";
  return `${entry.facet} ${entry.value}${stance} (${entry.sayingId})`;
}

function readEntries(output: string): CompiledLensEntry[] | null {
  try {
    const parsed = JSON.parse(output) as { entries?: CompiledLensEntry[] };
    return Array.isArray(parsed.entries) ? parsed.entries : null;
  } catch {
    return null;
  }
}

/** Every required entry, nothing outside the allowed ones, and no private word in a world. */
export const scoreCompileLens: TaskScorer<CompileLensExpected> = ({ output, testCase }) => {
  const entries = readEntries(output);
  const { allowed = [], privateWords = [], required = [] } = testCase.expected ?? { required: [] };

  if (!entries) {
    return createFixedScore({ conclusion: "The output has no entries.", score: 0 });
  }

  const missing = required.filter((expected) => !entries.some((entry) => matches(entry, expected)));

  const extra = entries.filter(
    (entry) => ![...required, ...allowed].some((expected) => matches(entry, expected)),
  );

  const leaked = entries.filter(
    (entry) =>
      entry.facet === "world" &&
      privateWords.some((word) => normalizeString(entry.value).includes(normalizeString(word))),
  );

  const problems = [
    ...missing.map((entry) => `Missed ${describe(entry)}.`),
    ...extra.map((entry) => `Added ${describe(entry)}, which the sentence doesn't ask for.`),
    ...leaked.map((entry) => `Put a private detail in ${describe(entry)}.`),
  ];

  return createFixedScore({
    conclusion: problems.length === 0 ? "None" : problems.join(" "),
    score: problems.length === 0 ? 10 : 0,
  });
};
