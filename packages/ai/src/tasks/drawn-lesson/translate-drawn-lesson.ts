import "server-only";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type HouseWords, hasHouseWords, toHouseWordsInput } from "../_utils/house-words";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { toBulletList } from "./answer-blocks";
import { type DrawnCallContext } from "./run-drawn-call";
import promptTemplate from "./translate-drawn-lesson.prompt.md";

const defaultModel = "anthropic/claude-sonnet-5.6";
const defaultFallbackModels = ["openai/gpt-6.1-terra"] as const;

const saidSchema = z.array(z.object({ number: z.int(), text: z.string() }));
const schema = z.object({ drawing: saidSchema, lines: saidSchema });

/** `most` letters fit where it stands. Left out for what's only read out loud. */
export type RoomyWord = { most?: number; text: string };

function numbered<T extends object>(rows: readonly T[]): string {
  return JSON.stringify(rows.map((row, index) => ({ number: index + 1, ...row })));
}

function inOrder(said: z.infer<typeof saidSchema>, count: number): string[] {
  const byNumber = new Map(said.map(({ number, text }) => [number, text.trim()]));
  return Array.from({ length: count }, (_, index) => byNumber.get(index + 1) ?? "");
}

/** The same lesson on the same drawing, in another language: each line, and each word that's on the drawing. */
export async function translateDrawnLesson({
  analytics,
  before,
  drawing,
  houseWords,
  language,
  libraryInput,
  lines,
  lost = [],
  model = defaultModel,
  problems = [],
  reasoning = "low",
  serviceTier,
  useFallback = true,
}: DrawnCallContext & {
  /** What it wrote for the drawing the first time, when some of it didn't fit. */
  before?: readonly string[];
  drawing: readonly RoomyWord[];
  houseWords?: HouseWords;
  language: string;
  lines: readonly string[];
  /** Rules the last translation left out. */
  lost?: readonly string[];
  problems?: readonly string[];
}) {
  const systemPrompt = fillPromptLanguages({
    learnerLanguage: language,
    targetLanguage: undefined,
    template: selectPromptVariants({
      template: promptTemplate,
      variants: {
        houseWords: hasHouseWords(houseWords),
        lost: lost.length > 0,
        problems: problems.length > 0,
      },
    }),
  });

  const userPrompt = formatUntrustedInput({
    DRAWING: numbered(drawing),
    LINES: numbered(lines.map((text) => ({ text }))),
    ...(lost.length > 0 && { MUST_SAY: toBulletList(lost) }),
    ...(before && { BEFORE: numbered(before.map((text) => ({ text }))) }),
    ...(problems.length > 0 && { PROBLEMS: toBulletList(problems) }),
    ...toHouseWordsInput(houseWords),
  });

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels: defaultFallbackModels,
    libraryInput,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "translate-drawn-lesson",
    useFallback,
    userPrompt,
  });

  return {
    data: {
      drawing: inOrder(result.output.drawing, drawing.length),
      lines: inOrder(result.output.lines, lines.length),
    },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
