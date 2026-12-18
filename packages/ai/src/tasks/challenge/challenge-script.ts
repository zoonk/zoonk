import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions } from "../../provider-options";
import { formatLocalContext } from "../_utils/language-context";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { CHALLENGE_MODELS } from "./challenge-models";
import { type BoundChallengePlan, getChallengeSystemPrompt } from "./challenge-plan";
import { describePlanForScript } from "./challenge-plan-paths";
import {
  type ChallengeCaseParams,
  challengeNoteSchema,
  challengePanelSchema,
} from "./challenge-schema";
import promptTemplate from "./challenge-script.prompt.md";

function idEnum(ids: readonly string[]) {
  const [first, ...rest] = [...new Set(ids)];
  return first === undefined ? null : z.enum([first, ...rest]);
}

function passesTime(plan: BoundChallengePlan): boolean {
  return plan.decisions.some((decision) => decision.choices.some((choice) => choice.timePasses));
}

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: what's said before a pick comes before the choices and what follows them. */
function buildFullScriptSchema(plan: BoundChallengePlan) {
  const from = idEnum(plan.team.map((slot) => slot.id)) ?? z.string();
  const message = z.object({ from, text: z.string() });

  const choice = z.object({
    id:
      idEnum(plan.decisions.flatMap((decision) => decision.choices.map((item) => item.id))) ??
      z.string(),
    text: z.string(),
    replies: z.array(message),
    panel: challengePanelSchema.nullable(),
    note: challengeNoteSchema,
  });

  return z.object({
    decisions: z.array(
      z.object({
        id: idEnum(plan.decisions.map((decision) => decision.id)) ?? z.string(),
        messages: z.array(message),
        prompt: z.string(),
        choices: z.array(choice),
      }),
    ),
    endings: z.array(
      z.object({
        id: idEnum(plan.endings.map((ending) => ending.id)) ?? z.string(),
        outcome: z.string(),
      }),
    ),
    summary: z.array(z.string()),
  });
}
/* oxlint-enable eslint/sort-keys */

type FullScript = z.infer<ReturnType<typeof buildFullScriptSchema>>;
type FullDecision = FullScript["decisions"][number];
type FullChoice = FullDecision["choices"][number];

type ScriptChoice = Omit<FullChoice, "panel" | "replies"> &
  Partial<Pick<FullChoice, "panel" | "replies">>;

export type ChallengeScript = Omit<FullScript, "decisions"> & {
  decisions: (Omit<FullDecision, "choices"> & { choices: ScriptChoice[] })[];
};

/**
 * `panel` only for a plan that lets time pass. A "What if" guess is answered by the panel its wait
 * reveals, so its choices have that panel and no replies.
 */
function buildChallengeScriptSchema({
  plan,
  variant,
}: Pick<ChallengeScriptParams, "plan" | "variant">) {
  const full = buildFullScriptSchema(plan);
  const decision = full.shape.decisions.element;
  const element = decision.shape.choices.element;

  const choice =
    variant === "whatIf"
      ? element.omit({ replies: true }).extend({ panel: challengePanelSchema })
      : element.omit({ ...(!passesTime(plan) && { panel: true }) });

  return full.extend({ decisions: z.array(decision.extend({ choices: z.array(choice) })) });
}

export type ChallengeScriptParams = Pick<
  ChallengeCaseParams,
  | "analytics"
  | "chapterTitle"
  | "courseTitle"
  | "country"
  | "field"
  | "language"
  | "level"
  | "model"
  | "practitioner"
  | "reasoning"
  | "serviceTier"
  | "speed"
  | "variant"
  | "useFallback"
> & { plan: BoundChallengePlan };

function buildUserPrompt({ plan, ...params }: ChallengeScriptParams): string {
  return [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}`,
    formatLocalContext({ country: params.country, language: params.language }).trim(),
    `LEVEL: ${params.level}`,
    `COURSE_TITLE: ${params.courseTitle}`,
    `CHAPTER_TITLE: ${params.chapterTitle}`,
    describePlanForScript(plan),
  ].join("\n");
}

export async function generateChallengeScript(params: ChallengeScriptParams) {
  const { analytics, model = CHALLENGE_MODELS.model, plan, reasoning, serviceTier, speed } = params;

  const systemPrompt = getChallengeSystemPrompt({
    ...params,
    template: promptTemplate,
    variants: { timeJumps: passesTime(plan) },
  });

  const userPrompt = buildUserPrompt(params);

  const providerOptions = buildProviderOptions({
    fallbackModels: CHALLENGE_MODELS.fallbackModels,
    model,
    serviceTier,
    speed,
    useFallback: params.useFallback ?? true,
  });

  const { provenance, result } = await runTaskGeneration({
    analytics,
    generate: () =>
      generateText({
        instructions: systemPrompt,
        model,
        output: Output.object<ChallengeScript>({ schema: buildChallengeScriptSchema(params) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: analytics?.contentScope !== "personal",
    systemPrompt,
    task: "challenge-script",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
