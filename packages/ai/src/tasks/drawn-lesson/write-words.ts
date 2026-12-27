import "server-only";
import { type z } from "zod";
import { readJson, readWordsChanges, toBulletList } from "./answer-blocks";
import { type DrawnCallContext, type DrawnTurn, runDrawnCall } from "./run-drawn-call";

/**
 * The words are where the dearer model is worth it: blind, Sonnet lost to Opus 0 to 20 and Gemini
 * Flash lost to Sonnet 0 to 24. Opus at `low`, told to answer right away, wrote as well as Opus
 * thinking first, in a third of the time. GPT-6.2 Sol came closest of the others (11 to 13), so it's
 * the one that steps in. Finished lessons in the prompt made it say more than a learner needs, and
 * the lessons written without them were the clearer ones to play (27 Dec 2026).
 */
const defaultModel = "anthropic/claude-opus-5.6";
const fallbackModels = [{ model: "openai/gpt-6.2-sol", reasoning: "low" }] as const;

export const NOW = "Answer right away, without thinking it over first.";

const MOST_PROBLEMS = 40;

/** Asks for what changes, never the whole lesson again. */
function formatRepair(problems: readonly string[]): string {
  return `A check by code found this in your lesson:\n${toBulletList(problems, MOST_PROBLEMS)}\n\nSolve all of it without losing what the words teach, and return only what changes, as one json block: a list of { "path": "where it is, such as cases[1].after", "value": the whole new value }.`;
}

/** Everything the writer of one lesson reads: the same for its first answer and for its repairs. */
export type LessonWriting = DrawnCallContext & {
  asked: string;
  systemPrompt: string;
  task: string;
};

function ask({ asked, ...writing }: LessonWriting, after: readonly DrawnTurn[] = []) {
  return runDrawnCall({
    fallbackModels,
    model: defaultModel,
    reasoning: "low",
    ...writing,
    turns: [{ role: "user", text: asked }, ...after],
  });
}

/** A lesson's words, as the answer's JSON. Null when it isn't JSON. */
export async function writeWords(writing: LessonWriting) {
  const { text, ...call } = await ask(writing);
  return { ...call, written: readJson(text) };
}

export async function repairWords({
  problems,
  written,
  ...writing
}: LessonWriting & { problems: readonly string[]; written: unknown }) {
  const { provenance, text } = await ask(writing, [
    { role: "assistant", text: JSON.stringify(written) },
    { role: "user", text: formatRepair(problems) },
  ]);

  return { changes: readWordsChanges(readJson(text)), provenance };
}

export type ParsedLesson<TLesson> =
  | { lesson: TLesson; problems: [] }
  | { lesson: null; problems: string[] };

export function parseLesson<TLesson>(
  schema: z.ZodType<TLesson>,
  value: unknown,
): ParsedLesson<TLesson> {
  const read = schema.safeParse(value);

  return read.success
    ? { lesson: read.data, problems: [] }
    : {
        lesson: null,
        problems: read.error.issues.map(
          (issue) => `${issue.path.map(String).join(".") || "the lesson"}: ${issue.message}`,
        ),
      };
}
