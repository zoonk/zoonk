import "server-only";
import { randomUUID } from "node:crypto";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import {
  combineTaskProvenance,
  sumLanguageModelUsage,
} from "../../provenance/combine-task-provenance";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import {
  type LevelTestLanguages,
  QUESTION_SITUATIONS,
  QUESTION_TESTS,
  formatLevelTestLanguages,
  formatWords,
  hashText,
  withLevelTestRules,
} from "./_utils/level-test-writing";
import { type LevelTestBankPart, getLevelTestQuestionBatches } from "./level-test-bank-parts";
import template from "./level-test-bank.prompt.md";
import {
  type LevelTestConfirmation,
  generateLevelTestConfirmations,
} from "./level-test-confirmations";
import {
  LEVEL_TEST_LEVELS,
  LEVEL_TEST_PASSAGE_WORDS,
  type LevelTestSkill,
  type TestLevel,
} from "./level-test-levels";

/**
 * A placement only sets where a learner starts, so the cheapest writer whose keys hold wins. On 2
 * pairs x 2 runs through the production check (5 Dec 2026, level-test-bank/cost-2026-12-sol),
 * GPT-6.2 Sol kept 91 of 96 questions to Fable's 88 and every kept key passed an independent solve
 * on both, at $221 against $2,702 per 1k checked samples and a 41 s p95 against 101 s. At
 * production size Sol kept 19 of 24 C1 questions to Fable's 17. Blind readers preferred Fable on
 * both English-learner runs and tied or split on the Portuguese ones; a verifier rejected four of
 * their five major claims, and two of about 48 B2 to C1 Sol items have a second defensible answer.
 * The comparison's own outcome was to keep Fable; the owner switched without a blind read, for
 * the cost (5 Dec 2026). Gemini 3.8 Flash kept 71 of 96 with an unsolvable item, and Fable at low
 * reasoning kept a factual flaw. Opus and Sonnet back Sol up: on 8 banks (11 Nov 2026) a blind
 * read preferred Fable to Opus on 6 and Opus left two keys ambiguous, and on 11 banks (8 Nov 2026)
 * Opus beat Sonnet by 0.58. On today's 23 banks, one run each (9 Dec 2026), both still wrote every
 * bank, Sonnet scoring 7.11 at $588/1k to Opus's 7.01 at $955/1k: too close to reorder unread.
 * Opus 5.6 filled all 24 sections of 2 banks with all 48 keys right (22 Dec 2026). Sonnet 5.6's 40
 * were right too, but it left one of its 24 sections empty, as 5.5 did in 2 of 23 banks.
 */
const defaultModel = "openai/gpt-6.2-sol";
const fallbackModels = ["anthropic/claude-opus-5.6", "anthropic/claude-sonnet-5.5"] as const;

/** The test's scoring counts on a one-in-four guess, so every question shows four options. */
const WRONG_OPTIONS = 3;
const OPTIONS_PER_QUESTION = WRONG_OPTIONS + 1;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what the question tests comes first, then the text, its question, the evidence for the answer, how a learner one level below would misread it, and the right option before the wrong ones. */
function createQuestionsSchema(level: TestLevel) {
  const questionSchema = z.object({
    tests: z.enum(QUESTION_TESTS[level]),
    passage: z.string(),
    question: z.string(),
    evidence: z.string(),
    lowerLevelMistake: z.string(),
    correctOption: z.string(),
    wrongOptions: z.array(z.string()),
  });

  return z.object({ questions: z.array(questionSchema) });
}
/* oxlint-enable eslint/sort-keys */

type GeneratedQuestion = z.infer<ReturnType<typeof createQuestionsSchema>>["questions"][number];

export type LevelTestQuestion = {
  skill: LevelTestSkill;
  level: TestLevel;
  passage: string;
  question: string;
  options: string[];
  answerIndex: number;
};

export type GenerateLevelTestBankSchema = {
  questions: LevelTestQuestion[];
  confirmations: LevelTestConfirmation[];
};

export type GenerateLevelTestBankParams = LevelTestLanguages & {
  model?: string;
  useFallback?: boolean;
  reasoning?: Reasoning;
  serviceTier?: ServiceTier;
  analytics?: AiGenerationContext;
};

function toTestQuestion({
  level,
  question,
  skill,
}: {
  level: TestLevel;
  question: GeneratedQuestion;
  skill: LevelTestSkill;
}): LevelTestQuestion {
  const answerIndex = hashText(`${question.passage}${question.question}`) % OPTIONS_PER_QUESTION;
  const { correctOption, passage, wrongOptions } = question;

  return {
    answerIndex,
    level,
    options: wrongOptions.slice(0, WRONG_OPTIONS).toSpliced(answerIndex, 0, correctOption),
    passage,
    question: question.question,
    skill,
  };
}

function buildQuestionsPrompt({
  level,
  situations,
  skill,
  ...languages
}: LevelTestLanguages & {
  level: TestLevel;
  situations: readonly string[];
  skill: LevelTestSkill;
}): string {
  return `
${formatLevelTestLanguages(languages)}
LEVEL: ${level}
SKILL: ${skill}
WORDS: ${formatWords(LEVEL_TEST_PASSAGE_WORDS[level][skill])}
SITUATIONS:
${situations.map((situation, index) => `- ${index + 1}: ${situation}`).join("\n")}
`;
}

async function writeQuestions({
  part: { count, offset, skill },
  ...params
}: GenerateLevelTestBankParams & {
  level: TestLevel;
  part: Exclude<LevelTestBankPart, "confirmations">;
}) {
  const { analytics, level, model = defaultModel, reasoning, useFallback = true } = params;
  const situations = QUESTION_SITUATIONS[level][skill].slice(offset, offset + count);
  const systemPrompt = withLevelTestRules({ ...params, template });
  const userPrompt = buildQuestionsPrompt({ ...params, situations, skill });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: params.serviceTier,
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object({ schema: createQuestionsSchema(level) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: true,
    systemPrompt,
    task: "level-test-bank",
  });

  const questions = result.output.questions
    .filter((question) => question.wrongOptions.length >= WRONG_OPTIONS)
    .map((question) => toTestQuestion({ level, question, skill }));

  return { data: { questions }, provenance, systemPrompt, usage: result.usage, userPrompt };
}

export async function generateLevelTestBankPart({
  part,
  ...params
}: GenerateLevelTestBankParams & { level: TestLevel; part: LevelTestBankPart }) {
  const result =
    part === "confirmations"
      ? await generateLevelTestConfirmations(params)
      : await writeQuestions({ ...params, part });

  const data: GenerateLevelTestBankSchema = { confirmations: [], questions: [], ...result.data };
  return { ...result, data };
}

/** Every level's questions, `questionsPerSkill` per skill: the bank its eval reads, levels side by side. */
export async function generateLevelTestBank({
  questionsPerSkill,
  ...params
}: GenerateLevelTestBankParams & { questionsPerSkill?: number }) {
  // The levels are one job, so their calls share a trace unless the caller's job already has one.
  const analytics = { ...params.analytics, traceId: params.analytics?.traceId ?? randomUUID() };

  const parts = await Promise.all(
    LEVEL_TEST_LEVELS.flatMap((level) =>
      getLevelTestQuestionBatches(questionsPerSkill).map((part) =>
        generateLevelTestBankPart({ ...params, analytics, level, part }),
      ),
    ),
  );

  return {
    data: { questions: parts.flatMap((part) => part.data.questions) },
    provenance: combineTaskProvenance(parts.map((part) => part.provenance)),
    systemPrompt: withLevelTestRules({ ...params, template }),
    usage: sumLanguageModelUsage(parts.map((part) => part.usage)),
    userPrompt: parts.map((part) => part.userPrompt).join("\n"),
  };
}
