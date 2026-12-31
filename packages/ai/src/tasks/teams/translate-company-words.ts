import "server-only";
import { replaceEmDashes } from "@zoonk/utils/em-dashes";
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

/** Its own, as a policy's third rule has, which stays. The number we send beside it is nobody's to read. */
function readOpening(text: string): string {
  return /^\s*\d+\s*[.):-]/u.exec(text)?.[0].replaceAll(/\s/gu, "") ?? "";
}

/** The lines that aren't there, lost a number (a day, a phone, an amount), or open with one that isn't theirs. */
export function findFlawedLines(lines: readonly string[], written: readonly string[]): string[] {
  return lines.filter((line, index) => {
    const text = written[index] ?? "";
    const kept = new Set(listDigits(text));

    return (
      text === "" ||
      readOpening(text) !== readOpening(line) ||
      listDigits(line).some((number) => !kept.has(number))
    );
  });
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
      LINES: JSON.stringify(lines.map((text, index) => ({ number: index + 1, text }))),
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
      findFlawedLines(params.lines, data.lines).length,
    draft: () => draftLines(params),
  });

  if (written.data.lines.includes("")) {
    throw new Error("A line of the company's words has no translation.");
  }

  return written;
}
