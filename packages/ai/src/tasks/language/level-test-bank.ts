import "server-only";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import {
  combineTaskProvenance,
  sumLanguageModelUsage,
} from "../../provenance/combine-task-provenance";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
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
import writing from "./level-test-message.prompt.md";

/**
 * A placement only sets where a learner starts, so the cheapest writer whose keys hold wins. The
 * comparison (`cost-2026-12-sol`) said to keep Fable; the owner switched to Sol without a blind
 * read, for the cost (5 Dec 2026). Sonnet comes last because it leaves some sections empty (22 Dec
 * 2026).
 */
const defaultModel = "openai/gpt-6.2-sol";
const fallbackModels = ["anthropic/claude-opus-5.6", "anthropic/claude-sonnet-5.5"] as const;

/** The test's scoring counts on a one-in-four guess, so every question shows four options. */
const WRONG_OPTIONS = 3;
const OPTIONS_PER_QUESTION = WRONG_OPTIONS + 1;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what the question tests comes first, then the text, its question, the evidence for the answer, how a learner one level below would misread it, and the right option before the wrong ones. */
function createQuestionsSchema(level: TestLevel, includeMessage: boolean) {
  const questionSchema = z.object({
    tests: z.enum(QUESTION_TESTS[level]),
    passage: z.string(),
    question: z.string(),
    evidence: z.string(),
    lowerLevelMistake: z.string(),
    correctOption: z.string(),
    wrongOptions: z.array(z.string()),
    ...(includeMessage ? { writingPrompt: z.string().min(1) } : {}),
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
  writingPrompt?: string;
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
    ...(typeof question.writingPrompt === "string"
      ? { writingPrompt: question.writingPrompt }
      : {}),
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
  part: { count, offset, skill, independent },
  ...params
}: GenerateLevelTestBankParams & {
  level: TestLevel;
  part: Exclude<LevelTestBankPart, "confirmations">;
}) {
  const { analytics, level, model = defaultModel, reasoning, useFallback = true } = params;
  const pool = QUESTION_SITUATIONS[level][skill];

  const situations = Array.from({ length: count }, (_, index) => {
    const position = offset + index;
    const situation = pool[position % pool.length] ?? pool[0];

    if (position < pool.length) {
      return situation;
    }

    return position < pool.length * 2
      ? `${situation}, a surprising change outdoors at a local event`
      : `${situation}, a new resident helping a neighbor`;
  });

  const includeMessage = Boolean(independent && skill === "reading");

  const systemPrompt = withLevelTestRules({
    ...params,
    template: includeMessage ? `${template}\n${writing}` : template,
  });

  const userPrompt = buildQuestionsPrompt({ ...params, situations, skill });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema: createQuestionsSchema(level, includeMessage),
    serviceTier: params.serviceTier,
    systemPrompt,
    task: "level-test-bank",
    useFallback,
    userPrompt,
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
