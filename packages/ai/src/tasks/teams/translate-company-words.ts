import "server-only";
import { replaceEmDashes } from "@zoonk/utils/string";
import { z } from "zod";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { type HouseWords, hasHouseWords, toHouseWordsInput } from "../_utils/house-words";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type TeamsTaskOptions, runTeamsTask } from "./run-teams-task";
import promptTemplate from "./translate-company-words.prompt.md";

/** Not measured on its own cases yet: see `read-document-points`. */
const CHAIN = ["openai/gpt-6.1-terra", "anthropic/claude-sonnet-5.6"] as const;

const schema = z.object({ lines: z.array(z.object({ number: z.int(), text: z.string() })) });

export type TranslateCompanyWordsParams = TeamsTaskOptions & {
  houseWords?: HouseWords;
  /** The one to write in. */
  language: string;
  /** In order, none of them empty. */
  lines: readonly string[];
};

function listDigits(text: string): string[] {
  return text.match(/\d+/gu) ?? [];
}

/** A line that isn't there, or that lost a number: a day, a phone, an amount. */
function countLost(lines: readonly string[], written: readonly string[]): number {
  return lines.filter((line, index) => {
    const text = written[index] ?? "";
    const kept = new Set(listDigits(text));
    return text === "" || listDigits(line).some((number) => !kept.has(number));
  }).length;
}

async function draftLines({
  houseWords,
  language,
  lines,
  ...options
}: TranslateCompanyWordsParams) {
  const { output, ...run } = await runTeamsTask({
    chain: CHAIN,
    input: {
      LINES: lines.map((line, index) => `${index + 1}. ${line}`).join("\n"),
      ...toHouseWordsInput(houseWords),
    },
    options,
    schema,
    systemPrompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: selectPromptVariants({
        template: promptTemplate,
        variants: { houseWords: hasHouseWords(houseWords) },
      }),
    }),
    task: "translate-company-words",
  });

  const written = new Map(output.lines.map(({ number, text }) => [number, text]));

  return {
    ...run,
    data: { lines: lines.map((_, index) => replaceEmDashes(written.get(index + 1) ?? "").trim()) },
  };
}

/** One text for each line, in the same order. Fails when one has none, since nobody signs a part of something. */
export async function translateCompanyWords(params: TranslateCompanyWordsParams) {
  const written = await draftAgainWhenFlawed({
    countProblems: ({ data }: Awaited<ReturnType<typeof draftLines>>) =>
      countLost(params.lines, data.lines),
    draft: () => draftLines(params),
  });

  if (written.data.lines.includes("")) {
    throw new Error("A line of the company's words has no translation.");
  }

  return written;
}
