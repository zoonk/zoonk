import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { getLessonCheckModels } from "../quality/lesson-check-models";
import {
  type LessonQualityIssue,
  lessonIssuesSchema,
  toLessonIssue,
} from "../quality/lesson-issues";
import { fillRespellingRules } from "./_utils/respelling-rules";
import { type LanguageLessonInputs, formatLanguageLessonInputs } from "./language-lesson";
import promptTemplate from "./language-lesson-check.prompt.md";

/**
 * At its default reasoning Opus 5.5 caught a planted "FRÉD-do" for "freddo" in 1 of 3 runs; at
 * medium it caught all 42 slips of the review eval, at the same cost, and flagged 3 of 27 clean runs
 * over arguable points (a final "m" a Brazilian reads as nasal). Low caught 7 of 12 Italian vowel
 * slips (5 Dec 2026, #3835).
 */
const defaultReasoning: Reasoning = "medium";

/**
 * The reviewer transcribes and judges every card, and code turns each closer respelling into an
 * issue. Asked only for issues, Opus 5.5 passed respellings that look familiar ("シート", which says
 * "sheet", for "seat"), and asked to list them itself, it left out some it had just judged wrong
 * (7 Dec 2026).
 */
/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: each card's sounds come before the issues found in them. */
const schema = z.object({
  respellings: z.array(
    z.object({
      screen: z.number().int(),
      wordIpa: z.string(),
      respelling: z.string(),
      readAloudIpa: z.string(),
      closerRespelling: z.string().nullable(),
    }),
  ),
  issues: lessonIssuesSchema.shape.issues,
});
/* oxlint-enable eslint/sort-keys */

type JudgedRespelling = z.infer<typeof schema>["respellings"][number];

const respelledCard = z.object({ pronunciation: z.string().min(1) });

/** A published lesson's cards come without their guides, so there is nothing to judge on them. */
function toRespellingIssues({
  card: { closerRespelling, readAloudIpa, screen, wordIpa },
  screens,
}: {
  card: JudgedRespelling;
  screens: CheckLanguageLessonParams["screens"];
}): LessonQualityIssue[] {
  const shown = respelledCard.safeParse(screens[screen - 1]?.content).data?.pronunciation;

  if (!shown || !closerRespelling || closerRespelling === shown) {
    return [];
  }

  return [
    {
      fix: `Write “${closerRespelling}”, and keep the tip in line with it.`,
      problem: `The respelling “${shown}” comes out as /${readAloudIpa}/ when its reader says it, but the word is /${wordIpa}/.`,
      screen,
    },
  ];
}

export type CheckLanguageLessonParams = LanguageLessonInputs & {
  /** Every screen as learners see it, in order. */
  screens: readonly { kind: string; content: unknown }[];
  writerModel: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

export async function checkLanguageLesson(params: CheckLanguageLessonParams) {
  const {
    analytics,
    reasoning = defaultReasoning,
    screens,
    serviceTier,
    useFallback = true,
  } = params;

  const reviewers = getLessonCheckModels({ kind: "language", writerModel: params.writerModel });
  const model = params.model ?? reviewers.model;

  const providerOptions = buildProviderOptions({
    fallbackModels: reviewers.fallbackModels,
    model,
    serviceTier,
    useFallback,
  });

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.learnerLanguage,
    targetLanguage: params.targetLanguage,
    template: fillRespellingRules({
      learnerLanguage: params.learnerLanguage,
      template: promptTemplate,
    }),
  });

  const numbered = screens.map((screen, index) => ({ screen: index + 1, ...screen }));

  const userPrompt = `${formatLanguageLessonInputs(params)}
SCREENS:
${JSON.stringify(numbered, null, 1)}
`;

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
    task: "language-lesson-check",
  });

  const { issues: listed, respellings } = result.output;

  const issues = [
    ...respellings.flatMap((card) => toRespellingIssues({ card, screens })),
    ...listed,
  ].map((issue) => toLessonIssue({ issue, screenCount: screens.length }));

  return { data: { issues }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
