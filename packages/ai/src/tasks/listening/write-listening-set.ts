import "server-only";
import { getBaseLanguage, getLanguageName } from "@zoonk/utils/languages";
import { Output, generateText } from "ai";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { formatCast } from "../_utils/cast";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import {
  appendStoredScriptRule,
  fillPromptLanguages,
  getPromptLanguageName,
} from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import {
  findListeningRenderProblems,
  findListeningSetProblems,
  repairListeningSet,
} from "./listening-set-checks";
import {
  LISTENING_QUESTION_FORMATS,
  type ListeningQuestionFormat,
  type ListeningSet,
  buildListeningSetSchema,
} from "./listening-set-schema";
import taskPrompt from "./write-listening-set.prompt.md";

/**
 * On 7 cases (8 Nov 2026), Terra scored 9.07 at $13.69/1k, Opus 8.71 at $146.30/1k and Luna 8.43.
 * Opus 5.6 beat 5.5 on 2 of 3 sets with 1 unresolved and had no flawed key to its 2, at $84/1k
 * against $106/1k (22 Dec 2026, `opus-5-6`).
 */
const defaultModel = "openai/gpt-6.1-terra";
const fallbackModels = ["anthropic/claude-opus-5.6"] as const;

const MIN_COUNT = 1;
const MAX_COUNT = 10;
const DEFAULT_OPTION_COUNT = 3;

export type WriteListeningSetParams = {
  /** Null for a school exam's listening. */
  exam: string | null;
  /** The part of the exam's listening paper, in the learner's language. */
  task: string;
  scriptLanguage: string;
  language: string;
  /** As the exam names it ("band 6"); null for the level the exam itself tests. */
  level: string | null;
  count: number;
  formats: readonly ListeningQuestionFormat[];
  optionCount?: number | null;
  /** Empty for the writer to use those it knows the exam has: notices rarely list them. */
  accents: readonly string[];
  plays: 1 | 2;
  /** At least one; each question names the one it tests. */
  skills: readonly { description: string; name: string }[];
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/** Multiple choice when none is a listening format. */
function getFormats(formats: readonly ListeningQuestionFormat[]) {
  const [first = "multipleChoice", ...rest] = LISTENING_QUESTION_FORMATS.filter((format) =>
    formats.includes(format),
  );

  return [first, ...rest] as const;
}

/** The recording's language by its plain name ("English"): the accents say which variety. */
function getScriptLanguageName(language: string): string {
  return getLanguageName({ targetLanguage: getBaseLanguage(language), userLanguage: "en" });
}

function getAccents({ accents }: WriteListeningSetParams) {
  const [first, ...rest] = accents;
  return first ? ([first, ...rest] as const) : null;
}

function formatAccents(params: WriteListeningSetParams): string {
  const accents = getAccents(params);

  if (accents) {
    return accents.join("; ");
  }

  const language = getScriptLanguageName(params.scriptLanguage);

  return params.formats.includes("order")
    ? `natural varieties of ${language} for the situation`
    : `the ones EXAM's recordings use, as varieties of ${language}`;
}

function getCount(count: number): number {
  return Math.min(Math.max(count, MIN_COUNT), MAX_COUNT);
}

function formatSkills(skills: WriteListeningSetParams["skills"]): string {
  return skills
    .map((skill, index) => `    ${index + 1}. ${skill.name}: ${skill.description}`)
    .join("\n");
}

function buildUserPrompt(params: WriteListeningSetParams): string {
  const formats = getFormats(params.formats);

  const optionCount = formats.includes("multipleChoice")
    ? `\n    OPTION_COUNT: ${params.optionCount ?? DEFAULT_OPTION_COUNT}`
    : "";

  return `
    ${params.exam ? `EXAM: ${params.exam}` : ""}
    TASK: ${params.task}
    SCRIPT_LANGUAGE: ${getScriptLanguageName(params.scriptLanguage)}
    LANGUAGE: ${getPromptLanguageName({ language: params.language })}
    LEVEL: ${params.level ?? "the level the exam tests"}
    COUNT: ${getCount(params.count)}
    FORMATS: ${formats.join(", ")}${optionCount}
    ACCENTS: ${formatAccents(params)}
    PLAYS: ${params.plays}
    SKILLS:
${formatSkills(params.skills)}
    ${formatCast({ country: null, language: params.scriptLanguage, seed: `${params.exam}:${params.task}` })}
  `;
}

/** The recording's language goes by its plain name, like `SCRIPT_LANGUAGE`: the accents name its variety. */
function buildSystemPrompt({
  formats,
  params,
}: {
  formats: readonly ListeningQuestionFormat[];
  params: WriteListeningSetParams;
}): string {
  const template = selectPromptVariants({
    template: taskPrompt,
    variants: {
      ...Object.fromEntries(
        LISTENING_QUESTION_FORMATS.map((format) => [format, formats.includes(format)]),
      ),
      exam: !formats.includes("order"),
    },
  });

  return fillPromptLanguages({
    learnerLanguage: params.language,
    template: appendStoredScriptRule({ targetLanguage: params.scriptLanguage, template }),
  }).replaceAll("{{TARGET_LANGUAGE}}", getScriptLanguageName(params.scriptLanguage));
}

/**
 * Shared Library content: the input never holds a learner's words. The set comes back with any
 * flaws still there, so the caller stores only clean sets.
 */
export async function writeListeningSet(params: WriteListeningSetParams, redraft = true) {
  const { analytics, model = defaultModel, reasoning, serviceTier, useFallback = true } = params;
  const formats = getFormats(params.formats);

  const request = {
    count: getCount(params.count),
    formats,
    optionCount: params.optionCount ?? null,
    skillCount: params.skills.length,
  };

  const systemPrompt = buildSystemPrompt({ formats, params });
  const userPrompt = buildUserPrompt(params);
  const schema = buildListeningSetSchema({ accents: getAccents(params), formats });
  const providerOptions = buildProviderOptions({ fallbackModels, model, serviceTier, useFallback });

  const draft = async () => {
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
      libraryInput: true,
      systemPrompt,
      task: "write-listening-set",
    });

    const set: ListeningSet = repairListeningSet(result.output, request);

    return {
      problems: findListeningSetProblems(set, request),
      provenance,
      renderProblems: findListeningRenderProblems(result.output),
      set,
      usage: result.usage,
    };
  };

  const { problems, provenance, renderProblems, set, usage } =
    redraft && !formats.includes("order")
      ? await draftAgainWhenFlawed({ countProblems: (output) => output.problems.length, draft })
      : await draft();

  const data = {
    problems: [...problems, ...findListeningRenderProblems(set)],
    ...(renderProblems.length > 0 ? { renderProblems } : {}),
    set,
  };

  return { data, provenance, systemPrompt, usage, userPrompt };
}
