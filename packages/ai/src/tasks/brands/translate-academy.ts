import "server-only";
import { toPlainLine } from "@zoonk/utils/text-repairs";
import { Output, generateText } from "ai";
import { z } from "zod";
import { formatUntrustedInput } from "../../evaluate/untrusted-input";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, buildProviderOptions, taskServiceTier } from "../../provider-options";
import { draftAgainWhenFlawed } from "../_utils/draft-again";
import { failFilteredAnswer, failUnfinishedAnswer } from "../_utils/filtered-answer";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { fillPageWords } from "./company-box-label";
import { countLinesInAnotherScript } from "./page-script";
import promptTemplate from "./translate-academy.prompt.md";

/** What a customer reads first in their language, so it takes a model that writes well. No eval has run yet. */
const defaultModel = "openai/gpt-6.1-terra";
const defaultReasoning: Reasoning = "none";
const fallbackModels = ["anthropic/claude-sonnet-5.6"] as const;

const CLOSING_MARK = /[\s.。…!！]+$/u;

export type AcademyLine = {
  kind: "example" | "lesson" | "line" | "page" | "product" | "shelf" | "title";
  text: string;
};

/** The ones that end a poster, a row or a box, where a full stop looks like a mistake. */
const WITHOUT_STOP = new Set<AcademyLine["kind"]>(["example", "lesson", "shelf", "title"]);

const schema = z.object({ lines: z.array(z.object({ number: z.int(), text: z.string() })) });

export type TranslateAcademyParams = {
  company: string;
  /** The app language to write in. */
  language: string;
  /** In the page's order, each course's title before its line and lessons. */
  lines: readonly AcademyLine[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

async function draftLines({
  analytics,
  company,
  language,
  lines,
  model = defaultModel,
  reasoning = defaultReasoning,
  useFallback = true,
}: TranslateAcademyParams) {
  const systemPrompt = fillPageWords({
    language,
    prompt: fillPromptLanguages({
      learnerLanguage: language,
      targetLanguage: undefined,
      template: promptTemplate,
    }),
  });

  const userPrompt = formatUntrustedInput({
    COMPANY: company,
    LINES: lines.map(({ kind, text }, index) => `${index + 1}. [${kind}] ${text}`).join("\n"),
  });

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    serviceTier: taskServiceTier("translate-academy"),
    useFallback,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      failUnfinishedAnswer(
        generateText({
          instructions: systemPrompt,
          model,
          output: Output.object({ schema }),
          prompt: userPrompt,
          providerOptions,
          reasoning,
        }),
      ),
    libraryInput: true,
    systemPrompt,
    task: "translate-academy",
  });

  failFilteredAnswer(result);

  const written = new Map(result.output.lines.map(({ number, text }) => [number, text]));

  return {
    data: {
      lines: lines.map(({ kind }, index) => {
        const text = toPlainLine(written.get(index + 1) ?? "");
        return WITHOUT_STOP.has(kind) ? text.replace(CLOSING_MARK, "") : text;
      }),
    },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}

/** One text for each line, in the same order. Fails when a line has none, since a page can't miss one. */
export async function translateAcademy(params: TranslateAcademyParams) {
  const written = await draftAgainWhenFlawed({
    countProblems: ({ data: { lines } }: Awaited<ReturnType<typeof draftLines>>) =>
      lines.filter((line) => line === "").length +
      countLinesInAnotherScript({ language: params.language, lines }),
    draft: () => draftLines(params),
  });

  if (written.data.lines.includes("")) {
    throw new Error("A line of the page has no translation.");
  }

  return written;
}
