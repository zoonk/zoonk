import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type CallWait, type Reasoning, chooseServiceTier } from "../../provider-options";
import { formatLocalContext, formatMoneyForms, getCountryName } from "../_utils/language-context";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./example-lines.prompt.md";

/**
 * In the `example-lines` eval (20 Nov 2026), Terra scored highest and left the fewest fitting lines
 * empty, where Luna and Muse Ember often wrote nothing for a developer's coding lesson.
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["meta/muse-ember-1.1", "google/gemini-3.5-flash-lite"] as const;

const schema = z.object({
  lines: z.array(z.object({ line: z.string().nullable(), screen: z.number().int() })),
});

/** `line` is the everyday example a personal one would replace; older lessons have only an `idea`. */
type ExampleLineScreen = { text: string; idea?: string; line?: string };

export type GenerateExampleLinesParams = {
  language: string;
  /** The country the lesson is set in; null is the language's own. */
  country: string | null;
  /** Where the learner said they live, only as they told us. */
  learnerHomeCountry: string | null;
  /** In lesson order. */
  screens: readonly ExampleLineScreen[];
  /** Already limited to the categories this task may read. */
  facts: string[];
  goal: string | null;
  preferences?: string[];
  /** This lesson's first, then the learner's latest from other lessons. */
  earlierLines?: readonly string[];
  /** "learner" when they're in the lesson now, "later" when written ahead in the background. */
  wait: CallWait;
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatScreens(screens: readonly ExampleLineScreen[]): string {
  return screens
    .map(({ idea, line, text }, index) => {
      const example = line ? `EVERYDAY_EXAMPLE: ${line}` : `IDEA: ${idea}`;
      return `${index + 1}.\nTEXT: ${text}\n${example}`;
    })
    .join("\n\n");
}

function formatHomeCountry({ language, learnerHomeCountry }: GenerateExampleLinesParams): string {
  if (!learnerHomeCountry) {
    return "none";
  }

  const money = formatMoneyForms({ country: learnerHomeCountry, language });
  const name = getCountryName(learnerHomeCountry);
  return money ? `${name}, money written ${money}` : name;
}

function buildUserPrompt(params: GenerateExampleLinesParams): string {
  return `
    LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}
${formatLocalContext({ country: params.country, language: params.language, shared: false })}
    HOME_COUNTRY: ${formatHomeCountry(params)}

SCREENS:
${formatScreens(params.screens)}

${formatUntrustedInput({
  EARLIER_LINES: params.earlierLines?.map((line) => `- ${line}`).join("\n") || "none",
  FACTS: params.facts.map((fact) => `- ${fact}`).join("\n") || "none",
  GOAL: params.goal ?? "none",
  PREFERENCES: JSON.stringify(params.preferences ?? []),
})}
  `;
}

/** Matched by the number the model gave it; null for a screen it left out. */
function toScreenLines({
  lines,
  screenCount,
}: {
  lines: readonly { line: string | null; screen: number }[];
  screenCount: number;
}): (string | null)[] {
  return Array.from(
    { length: screenCount },
    (_, index) => lines.find((entry) => entry.screen === index + 1)?.line?.trim() || null,
  );
}

/** Callers store the nulls too, so the model isn't asked again for the same facts. */
export async function generateExampleLines(params: GenerateExampleLinesParams) {
  const { analytics, model = defaultModel, reasoning, useFallback = true, wait } = params;
  const userPrompt = buildUserPrompt(params);

  const systemPrompt = promptTemplate;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    model,
    reasoning,
    schema,
    serviceTier: chooseServiceTier({ wait }),
    systemPrompt,
    task: "example-lines",
    useFallback,
    userPrompt,
    versionedPrompt: promptTemplate,
  });

  const lines = toScreenLines({ lines: result.output.lines, screenCount: params.screens.length });

  return { data: { lines }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
