import "server-only";
import { Output, generateText } from "ai";
import { z } from "zod";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { buildProviderOptions } from "../../provider-options";
import { NEUTRAL_ADDRESS_PROMPT } from "../_utils/address-form";
import { formatDataBlock } from "../_utils/data-tables-prompt";
import { formatLocalContext } from "../_utils/language-context";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { selectPromptVariants } from "../_utils/prompt-variants";
import { type ChallengeVisual, writtenChallengeVisualOf } from "../visuals/visual-schema";
import { CHALLENGE_MODELS } from "./challenge-models";
import promptTemplate from "./challenge-plan.prompt.md";
import { type ChallengeCaseParams, challengeCaseSchema } from "./challenge-schema";

const knownSchema = z.enum(["start", "later"]);

const { meters, mission, panels, setting, skills, team, title } = challengeCaseSchema.shape;

/* oxlint-disable eslint/sort-keys -- Structured output follows schema property order: the facts come before the panels and decisions that use them. */
const planChoiceSchema = z.object({
  id: z.string(),
  move: z.string(),
  quality: z.enum(["strong", "fair", "weak"]),
  buys: z.string(),
  costs: z.string(),
  establishes: z.array(z.string()),
  timePasses: z.string().nullable(),
  next: z.string(),
});

function buildJobPlanSchema({ data }: { data: boolean }) {
  return z.object({
    title,
    setting,
    mission,
    deadline: z.string(),
    team,
    skills,
    meters,
    facts: z.array(
      z.object({ id: z.string(), fact: z.string(), derivation: z.string(), known: knownSchema }),
    ),
    visuals: z.array(
      z.object({ id: z.string(), known: knownSchema, visual: writtenChallengeVisualOf({ data }) }),
    ),
    panels,
    startDecisionId: z.string(),
    decisions: z.array(
      z.object({
        id: z.string(),
        situation: z.string(),
        pull: z.string(),
        insight: z.string(),
        skills: z.array(z.string()),
        visual: z.string().nullable(),
        choices: z.array(planChoiceSchema),
      }),
    ),
    endings: z.array(
      z.object({ id: z.string(), result: z.string(), restsOn: z.array(z.string()) }),
    ),
  });
}
/* oxlint-enable eslint/sort-keys */

/** Table-drawn charts only with `DATA`, so a call without tables never reads their schema. */
function getChallengePlanSchema({ data, variant }: Pick<ChallengeCaseParams, "data" | "variant">) {
  const jobPlanSchema = buildJobPlanSchema({ data: Boolean(data?.length) });
  return variant === "work" ? jobPlanSchema : jobPlanSchema.omit({ deadline: true });
}

export type ChallengePlan = Omit<z.infer<ReturnType<typeof buildJobPlanSchema>>, "deadline"> & {
  deadline?: string;
};

type PlannedVisual = ChallengePlan["visuals"][number];

export type BoundChallengePlan = Omit<ChallengePlan, "visuals"> & {
  visuals: (Omit<PlannedVisual, "visual"> & { visual: ChallengeVisual })[];
};

export type ChallengePlanParams = ChallengeCaseParams;

function formatList(items: readonly string[]): string {
  return items.map((item) => `\n- ${item}`).join("");
}

function buildUserPrompt(params: ChallengePlanParams): string {
  const lines = [
    `LANGUAGE: ${getPromptLanguageName({ language: params.language, region: params.country })}`,
    formatLocalContext({ country: params.country, language: params.language }).trim(),
    `LEVEL: ${params.level}`,
    params.field && `FIELD: ${params.field}`,
    `COURSE_TITLE: ${params.courseTitle}`,
    `CHAPTER_TITLE: ${params.chapterTitle}`,
    params.chapterDescription && `CHAPTER_DESCRIPTION: ${params.chapterDescription}`,
    `SKILLS: ${formatList(
      params.skills.map((skill) =>
        skill.description ? `${skill.name}: ${skill.description}` : skill.name,
      ),
    )}`,
    params.problems?.length && `PROBLEMS_TO_AVOID: ${formatList(params.problems)}`,
  ];

  return `${lines.filter(Boolean).join("\n")}\n${formatDataBlock(params.data)}`;
}

export function getChallengeSystemPrompt({
  data,
  field,
  practitioner,
  template,
  variant,
  variants,
}: Pick<ChallengeCaseParams, "data" | "field" | "practitioner" | "variant"> & {
  template: string;
  variants?: Readonly<Record<string, boolean>>;
}): string {
  const job = variant === "work";

  const prompt = selectPromptVariants({
    template,
    variants: {
      data: Boolean(data?.length),
      field: job && Boolean(field),
      job,
      noData: !data?.length,
      practitioner: Boolean(practitioner),
      whatIf: !job,
      work: job && !field,
      ...variants,
    },
  });

  return `${prompt}\n${NEUTRAL_ADDRESS_PROMPT}`;
}

export async function generateChallengePlan(params: ChallengePlanParams) {
  const { analytics, model = CHALLENGE_MODELS.model, reasoning, serviceTier, speed } = params;

  const systemPrompt = getChallengeSystemPrompt({ ...params, template: promptTemplate });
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
        output: Output.object<ChallengePlan>({ schema: getChallengePlanSchema(params) }),
        prompt: userPrompt,
        providerOptions,
        reasoning,
      }),
    libraryInput: analytics?.contentScope !== "personal",
    systemPrompt,
    task: "challenge-plan",
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
