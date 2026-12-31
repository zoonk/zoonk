import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { fillPromptLanguages } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { runObjectTask } from "../_utils/run-object-task";
import { fillStageRules } from "../_utils/stage";
import { getLessonCheckModels } from "../quality/lesson-check-models";
import {
  type LessonQualityIssue,
  lessonIssuesSchema,
  toLessonIssue,
} from "../quality/lesson-issues";
import { fillLanguageBasics } from "./_utils/language-basics";
import { fillRespellingRules } from "./_utils/respelling-rules";
import { fillSpokenLimits } from "./_utils/spoken-limits";
import promptTemplate from "./language-lesson-check.prompt.md";
import { type LanguageLessonInputs, formatLanguageLessonInputs } from "./language-lesson-inputs";
import { readStageRules } from "./language-lesson-stage";

/**
 * At its default reasoning Opus misses some planted respelling slips, and at low it misses many; at
 * medium it caught them all in the review eval, at the same cost, flagging few clean lessons
 * (#3835).
 */
const defaultReasoning: Reasoning = "medium";

/**
 * The reviewer transcribes and judges every card, and code turns each closer respelling into an
 * issue. Asked only for issues, Opus passes respellings that look familiar ("シート", which says
 * "sheet", for "seat"), and asked to list them itself, it leaves out some it just judged wrong.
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
  unshownLines?: readonly { forms: readonly string[]; line: string }[];
  writerModel: string;
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

function formatUnshownLines(lines: CheckLanguageLessonParams["unshownLines"] = []): string {
  return lines.length > 0
    ? `
UNSHOWN_FORMS:
${lines.map(({ forms, line }) => `- “${line}”: ${forms.map((form) => `“${form}”`).join(", ")}`).join("\n")}
`
    : "";
}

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

  const { knowsBasics, maxSpoken, maxTheirWords, stage } = readStageRules(params);

  const rules = selectPromptVariants({
    template: fillStageRules({ stage: params.readerStage, template: promptTemplate }),
    variants: {
      first: stage === "first",
      knowsBasics,
      proficient: stage === "proficient",
      scene: params.scene ?? false,
      school: Boolean(params.readerStage),
      shortTurns: maxTheirWords !== null,
      unshownForms: Boolean(params.unshownLines?.length),
    },
  });

  const template = fillSpokenLimits({
    limits: maxSpoken,
    template: fillLanguageBasics(rules).replaceAll("{{MAX_THEIR_WORDS}}", String(maxTheirWords)),
  });

  const systemPrompt = fillPromptLanguages({
    learnerLanguage: params.learnerLanguage,
    targetLanguage: params.targetLanguage,
    template: fillRespellingRules({ learnerLanguage: params.learnerLanguage, template }),
  });

  const numbered = screens.map((screen, index) => ({ screen: index + 1, ...screen }));

  const userPrompt = `${formatLanguageLessonInputs(params)}
SCREENS:
${JSON.stringify(numbered, null, 1)}
${formatUnshownLines(params.unshownLines)}`;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels: reviewers.fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "language-lesson-check",
    useFallback,
    userPrompt,
  });

  const { issues: listed, respellings } = result.output;

  const issues = [
    ...respellings.flatMap((card) => toRespellingIssues({ card, screens })),
    ...listed,
  ].map((issue) => toLessonIssue({ issue, screenCount: screens.length }));

  return { data: { issues }, provenance, systemPrompt, usage: result.usage, userPrompt };
}
