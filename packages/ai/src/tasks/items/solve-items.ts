import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { type GeneratedItem, OPTION_LETTERS, type OptionSelect } from "./item-schemas";
import promptTemplate from "./solve-items.prompt.md";
import testTaskPrompt from "./solve-test-tasks.prompt.md";

/**
 * A missed wrong key reaches every learner who gets the item, so catching them comes first. In the
 * `solve-items` eval, Terra caught every planted wrong key at low; Sonnet missed some at low and
 * none at high, so it backs Terra up at high.
 */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "low";
const fallbackModels = [{ model: "anthropic/claude-sonnet-5.5", reasoning: "high" }] as const;

const VERDICTS = ["none", "true", "false", "undecidable"] as const;

type OptionLetter = (typeof OPTION_LETTERS)[number];
type Answer = (OptionLetter | (typeof VERDICTS)[number])[];

export type SolvableItem = Extract<GeneratedItem, { format: "multipleChoice" | "trueFalse" }>;

/** `picks` holds option indexes and is empty when no option is right; `isTrue` is null when the statement can't be judged. */
export type ItemSolution =
  | { format: "multipleChoice"; picks: number[]; work: string }
  | { format: "trueFalse"; isTrue: boolean | null; work: string };

export type SolveItemsParams = {
  heldFor?: "mock" | "test" | null;
  items: readonly SolvableItem[];
  select?: OptionSelect;
  /** What every item is about: a passage, a case, a chart's data, a recording's script or a law's articles. */
  stimulus?: string | null;
  /** Excerpts of the laws and guidelines the items were written from, which learners don't see. */
  officialText?: string | null;
  /** Names of the laws the items rest on whose text couldn't be read. */
  unreadLaws?: readonly string[];
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the work before the answer it leads to. */
const schema = z.object({
  answers: z.array(
    z.object({
      item: z.number().int(),
      work: z.string(),
      answer: z.array(z.enum([...OPTION_LETTERS, ...VERDICTS])),
    }),
  ),
});
/* oxlint-enable eslint/sort-keys */

function isOptionLetter(value: string): value is OptionLetter {
  return OPTION_LETTERS.some((letter) => letter === value);
}

/** Only what the learner sees: never the difficulty, the key, its reasons or misconceptions. */
function toQuestion({
  index,
  item,
  select,
}: {
  index: number;
  item: SolvableItem;
  select: OptionSelect;
}) {
  const shown = {
    item: index + 1,
    ...(item.context ? { context: item.context } : {}),
    ...(item.visual ? { [item.visual.kind]: item.visual } : {}),
    ...(item.image ? { picture: item.image.prompt } : {}),
  };

  if (item.format === "trueFalse") {
    return { ...shown, statement: item.statement };
  }

  const options = item.options.map(
    (option, optionIndex) => [OPTION_LETTERS[optionIndex] ?? "", option.text] as const,
  );

  // oxlint-disable-next-line eslint/sort-keys -- The model reads the question before its options.
  return { ...shown, question: item.question, pick: select, options: Object.fromEntries(options) };
}

function toSolution({
  answer,
  item,
  work,
}: {
  answer: Answer;
  item: SolvableItem;
  work: string;
}): ItemSolution {
  if (item.format === "trueFalse") {
    const [verdict] = answer;
    const judged = answer.length === 1 && (verdict === "true" || verdict === "false");
    return { format: "trueFalse", isTrue: judged ? verdict === "true" : null, work };
  }

  const letters = answer.filter((value) => isOptionLetter(value));

  const picks =
    letters.length === answer.length
      ? [...new Set(letters.map((letter) => OPTION_LETTERS.indexOf(letter)))]
      : [];

  return { format: "multipleChoice", picks, work };
}

function formatLaws({
  officialText,
  unreadLaws = [],
}: Pick<SolveItemsParams, "officialText" | "unreadLaws">): Record<string, string> {
  return {
    ...(officialText ? { OFFICIAL_TEXT: officialText } : {}),
    ...(unreadLaws.length > 0 ? { UNREAD_LAWS: unreadLaws.join(" | ") } : {}),
  };
}

/** Solves the items without their keys. Each solution is in its item's place, and null when the model skipped it. */
export async function solveItems(params: SolveItemsParams) {
  const {
    analytics,
    items,
    model = defaultModel,
    officialText,
    reasoning = defaultReasoning,
    select = 1,
    serviceTier,
    stimulus,
    unreadLaws = [],
    useFallback = true,
  } = params;

  const multipleChoice = items.some((item) => item.format === "multipleChoice");
  const trueFalse = items.some((item) => item.format === "trueFalse");

  const systemPrompt = selectPromptVariants({
    template: promptTemplate,
    variants: {
      both: multipleChoice && trueFalse,
      multipleChoice,
      officialText: Boolean(officialText),
      source: Boolean(stimulus),
      trueFalse,
      unreadLaws: unreadLaws.length > 0,
    },
  });

  const questions = items.map((item, index) => toQuestion({ index, item, select }));

  const userPrompt = formatUntrustedInput({
    ...(stimulus ? { SOURCE: stimulus } : {}),
    ...formatLaws({ officialText, unreadLaws }),
    QUESTIONS: JSON.stringify(questions, null, 1),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: !params.heldFor,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "solve-items",
    useFallback,
    userPrompt,
  });

  const solutions = items.map((item, index) => {
    const solved = result.output.answers.find((entry) => entry.item === index + 1);
    return solved ? toSolution({ answer: solved.answer, item, work: solved.work }) : null;
  });

  return { data: { solutions }, provenance, systemPrompt, usage: result.usage, userPrompt };
}

const testSolutions = z.object({
  answers: z.array(
    z.object({
      item: z.int(),
      positions: z.array(z.int()).nullable(),
      text: z.string().nullable(),
      unique: z.boolean(),
      value: z.number().nullable(),
      work: z.string(),
    }),
  ),
});

export async function solveTestTasks({
  analytics,
  officialText,
  questions,
  unreadLaws = [],
}: Pick<SolveItemsParams, "analytics" | "officialText" | "unreadLaws"> & {
  questions: readonly ({ question: string } & (
    | { format: "typed" | "numeric"; context: string | null }
    | { format: "order"; steps: string[] }
    | { format: "matchPairs"; left: string[]; right: string[] }
  ))[];
}) {
  const { result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: false,
    model: defaultModel,
    reasoning: defaultReasoning,
    schema: testSolutions,
    serviceTier: undefined,
    systemPrompt: selectPromptVariants({
      template: testTaskPrompt,
      variants: { officialText: Boolean(officialText), unreadLaws: unreadLaws.length > 0 },
    }),
    task: "solve-items",
    useFallback: true,
    userPrompt: formatUntrustedInput({
      ...formatLaws({ officialText, unreadLaws }),
      QUESTIONS: JSON.stringify(
        questions.map((question, index) => ({ ...question, item: index + 1 })),
      ),
    }),
  });

  return result.output.answers;
}
