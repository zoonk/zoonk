import "server-only";
import { aimForCharacters } from "@zoonk/utils/character-target";
import { normalizeProgramOutput } from "@zoonk/utils/program-output";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { fillPromptLanguages, getPromptLanguageName } from "../_utils/prompt-language";
import taskPrompt from "./activity-hint.prompt.md";

const basePrompt = `${taskPrompt}\n${NEUTRAL_ADDRESS_PROMPT}`;

const HINT_TARGET = 220;

/**
 * On 20 cases × 3 runs (18 Dec 2026), Luna passed every code check at 1.6 s p50, 2.8 s p95 and
 * $0.40/1k (comparisons `default-haiku-none`, `default-flash-lite`). Without reasoning it took
 * 1.0 s, but blind readers leaned to the default (`luna-none`). Haiku 5.5 at low reasoning backs it
 * up at 1.5 s p50, 4.2 s p95 and $0.32/1k: on the app's own `RUN_CHECK` it never called a run that
 * stopped early or ran on the learner's changed input a match, though once it named that input.
 * Flash Lite (0.9 s, $1.34/1k) did both and invented mistakes the learner's code didn't have.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "medium";
const fallbackModels = [{ model: "anthropic/claude-haiku-5.5", reasoning: "low" }] as const;

const focusSchema = z
  .object({ index: z.number().int().positive(), kind: z.enum(["line", "input"]) })
  .strict();

const schema = z.object({
  focus: focusSchema.nullable(),
  text: aimForCharacters(z.string(), HINT_TARGET),
});

export type ActivityHintSchema = z.infer<typeof schema>;

/** A program's last run on the work as it is now; absent when the learner edited since. */
export type ActivityHintRun = {
  error: string | null;
  output: string;
  readLines: number | null;
  stop?: "done" | "error" | "timeout" | "tooMuchOutput";
};

export type ActivityHintWork =
  | {
      kind: "code";
      /** The whole program as it is now, the learner's edits in place. */
      code: string;
      /** The input lines the program reads, as the learner left them. */
      input: readonly string[];
      run: ActivityHintRun | null;
    }
  | {
      kind: "sql";
      query: string;
      run: { columns: readonly string[]; error: string | null; rows: readonly string[][] } | null;
    };

export type ActivityHintReference =
  | {
      kind: "code";
      editableLines: readonly number[];
      expectedOutput: string;
      input: readonly string[];
      language: string;
      solution: string;
      starterCode: string;
    }
  | {
      kind: "sql";
      expected: { columns: readonly string[]; rows: readonly string[][] };
      solution: string;
      tables: string;
    };

export type ActivityHintParams = {
  analytics?: AiGenerationContext;
  /** What a known mistake looks like (an output, or a described query) and what it means. */
  commonMistakes: readonly { feedback: string; sign: string }[];
  explanation: string;
  language: string;
  model?: string;
  previousHint: string | null;
  prompt: string;
  reasoning?: Reasoning;
  reference: ActivityHintReference;
  taught: readonly string[];
  useFallback?: boolean;
  work: ActivityHintWork;
};

function numbered(text: string): string {
  return text
    .split("\n")
    .map((line, index) => `${index + 1}| ${line}`)
    .join("\n");
}

function formatReference(reference: ActivityHintReference, explanation: string): string {
  if (reference.kind === "sql") {
    return `
TABLES:
${reference.tables}
EXPECTED_RESULT (columns: ${reference.expected.columns.join(", ")}):
${reference.expected.rows.map((row) => row.join(" | ")).join("\n")}
SOLUTION:
${reference.solution}
WHY_IT_WORKS: ${explanation}`;
  }

  return `
PROGRAM_LANGUAGE: ${reference.language}
STARTER_CODE:
${numbered(reference.starterCode)}
EDITABLE_LINES: ${reference.editableLines.join(", ")}
PROGRAM_INPUT (lines the program can read):
${reference.input.length > 0 ? numbered(reference.input.join("\n")) : "none"}
EXPECTED_OUTPUT:
${numbered(reference.expectedOutput)}
SOLUTION:
${numbered(reference.solution)}
WHY_IT_WORKS: ${explanation}`;
}

function formatRun(work: ActivityHintWork): string {
  if (!work.run) {
    return "not run since the last edit";
  }

  if (work.kind === "sql") {
    return work.run.error
      ? `error: ${work.run.error}`
      : `columns: ${work.run.columns.join(", ")}\n${work.run.rows.map((row) => row.join(" | ")).join("\n")}`;
  }

  const read = work.run.readLines === null ? "" : `\n(read ${work.run.readLines} input line(s))`;

  return `${work.run.output || "(printed nothing)"}${work.run.error ? `\nerror: ${work.run.error}` : ""}${read}`;
}

function sameLines(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((line, index) => line === second[index]);
}

const EARLY_STOPS = {
  error: "stopped with an error",
  timeout: "stopped because it ran too long, so it can't match yet",
  tooMuchOutput: "stopped because it printed too much, so it can't match yet",
} as const;

/**
 * What the app already knows about the last run, compared the way the grader compares it, so the
 * hint never guesses whether it matched: a model told learners a run matched when it didn't.
 */
function runCheck(work: ActivityHintWork, reference: ActivityHintReference): string | null {
  if (work.kind !== "code" || reference.kind !== "code") {
    return null;
  }

  if (!work.run) {
    return "not run since the last edit";
  }

  if (!sameLines(work.input, reference.input)) {
    return "ran on the learner's own input lines, not the program's";
  }

  const stop = work.run.error ? "error" : (work.run.stop ?? "done");

  if (stop !== "done") {
    return EARLY_STOPS[stop];
  }

  const printed = normalizeProgramOutput(work.run.output).split("\n");
  const expected = normalizeProgramOutput(reference.expectedOutput).split("\n");
  const rows = Math.max(printed.length, expected.length);

  const differs = Array.from({ length: rows }, (_, index) => index).find(
    (index) => printed[index] !== expected[index],
  );

  const unread =
    reference.input.length > 0 && work.run.readLines === 0
      ? ", and it read none of the input lines"
      : "";

  return differs === undefined
    ? "matches the expected output"
    : `differs from the expected output, first at row ${differs + 1}${unread}`;
}

function formatWork(work: ActivityHintWork, previousHint: string | null): Record<string, string> {
  const fields: Record<string, string> =
    work.kind === "sql"
      ? { LEARNER_QUERY: work.query, LEARNER_RESULT: formatRun(work) }
      : {
          LEARNER_CODE: numbered(work.code),
          LEARNER_INPUT: work.input.length > 0 ? numbered(work.input.join("\n")) : "none",
          LEARNER_RUN: formatRun(work),
        };

  return previousHint ? { ...fields, PREVIOUS_HINT: previousHint } : fields;
}

/** A hint about one learner's own work, which they wait for and nobody else sees. */
export async function activityHint({
  analytics,
  commonMistakes,
  explanation,
  language,
  model = defaultModel,
  previousHint,
  prompt,
  reasoning = defaultReasoning,
  reference,
  taught,
  useFallback = true,
  work,
}: ActivityHintParams) {
  const mistakes =
    commonMistakes.length > 0
      ? commonMistakes
          .map((mistake) => `- looks like:\n${mistake.sign}\n  means: ${mistake.feedback}`)
          .join("\n")
      : "none";

  const check = runCheck(work, reference);

  const userPrompt = `
LANGUAGE: ${getPromptLanguageName({ language })}
EXERCISE: ${prompt}
REFERENCE:${formatReference(reference, explanation)}
TAUGHT:
${taught.length > 0 ? taught.map((text) => `- ${text}`).join("\n") : "none"}
COMMON_MISTAKES:
${mistakes}
${check ? `RUN_CHECK: ${check}\n` : ""}
${formatUntrustedInput(formatWork(work, previousHint))}
`;

  const systemPrompt = fillPromptLanguages({ learnerLanguage: language, template: basePrompt });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier: taskServiceTier("activity-hint"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    systemPrompt,
    task: "activity-hint",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
