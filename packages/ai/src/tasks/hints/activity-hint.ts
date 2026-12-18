import "server-only";
import { aimForCharacters } from "@zoonk/utils/character-target";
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
 * On 19 cases × 3 runs (18 Dec 2026), Luna passed every code check at 1.5 s p50 and $0.36/1k
 * (comparisons `default-haiku-none`, `default-flash-lite`). Without reasoning it took 1.0 s, but
 * blind readers leaned to the default (`luna-none`). Flash Lite answers in 0.9 s at $1.31/1k and
 * backs it up, though it told learners 4 times in 57 something false about their output; with the
 * app's own `RUN_CHECK` it still called a run on the learner's changed input a match 3 of 3 times,
 * while Luna explained it every time (18 Dec 2026, rerun after `RUN_CHECK`). Haiku 5.5
 * took 3.2 s, over the 2 s budget, and without reasoning sent them to a line they can't edit.
 */
const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["google/gemini-3.5-flash-lite"] as const;

const focusSchema = z
  .object({ index: z.number().int().positive(), kind: z.enum(["line", "input", "outputRow"]) })
  .strict();

const schema = z.object({
  focus: focusSchema.nullable(),
  text: aimForCharacters(z.string(), HINT_TARGET),
});

export type ActivityHintSchema = z.infer<typeof schema>;

/** A program's last run on the work as it is now; absent when the learner edited since. */
export type ActivityHintRun = { error: string | null; output: string; readLines: number | null };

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

function outputLines(output: string): string[] {
  const lines = output.split(/\r?\n/u).map((line) => line.trimEnd());
  const end = lines.findLastIndex((line) => line !== "") + 1;
  return lines.slice(0, end);
}

function sameLines(first: readonly string[], second: readonly string[]): boolean {
  return first.length === second.length && first.every((line, index) => line === second[index]);
}

/**
 * What the app already knows about the last run, so the hint never guesses whether it matched:
 * a model told learners their output matched when it didn't.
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

  if (work.run.error) {
    return "stopped with an error";
  }

  const printed = outputLines(work.run.output);
  const expected = outputLines(reference.expectedOutput);
  const row = Math.max(printed.length, expected.length);

  const differs = Array.from({ length: row }, (_, index) => index).find(
    (index) => printed[index] !== expected[index],
  );

  return differs === undefined
    ? "matches the expected output"
    : `differs from the expected output, first at row ${differs + 1}`;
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
  reasoning,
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
