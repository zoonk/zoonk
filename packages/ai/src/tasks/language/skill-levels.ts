import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { Output, generateText } from "ai";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { runTaskGeneration } from "../../provenance/run-task-generation";
import { type Reasoning, type ServiceTier, buildProviderOptions } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import promptTemplate from "./skill-levels.prompt.md";

/**
 * On the skill-levels eval's 102 labeled skills, three runs each (2 Dec 2026), Luna at medium, its
 * default, placed 96% right at $0.79 per 1k runs, 14 s p95; at low it fell to 90% (8 Nov). Gemini 4
 * Neon at low placed 98.4% at $43.25 and 28 s p95, as Gemini 4 Carbon did at $162 and 235 s; Neon
 * at its default placed 99.3% at $182. Ergo 1.0 placed 93.8% at $52.94, one run flipping most of a
 * B1/B2 lesson. Haiku 5.5 and Gemini's Flash Lite models stayed under 89%.
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "medium";
const fallbackModels = [{ model: "google/gemini-4-neon", reasoning: "low" }] as const;

const schema = z.object({
  skills: z.array(z.object({ id: z.string(), level: z.enum(["lower", "upper"]) })),
});

type SkillLevelsSkill = {
  id: string;
  name: string;
  description: string;
  /** The band's two levels, such as A1 and A2. */
  band: readonly [CefrLevel, CefrLevel];
};

export type SkillLevelsParams = {
  targetLanguage: string;
  skills: readonly SkillLevelsSkill[];
  model?: string;
  serviceTier?: ServiceTier;
  useFallback?: boolean;
  reasoning?: Reasoning;
  analytics?: AiGenerationContext;
};

export type SkillLevel = { id: string; level: CefrLevel };

type Answer = z.infer<typeof schema>["skills"][number];

/** The prompt numbers the skills, so the model copies a short id instead of a UUID. */
function toPromptId(index: number): string {
  return String(index + 1);
}

function formatSkills(skills: readonly SkillLevelsSkill[]): string {
  return skills
    .map(
      (skill, index) =>
        `${toPromptId(index)}. ${skill.band[0]} or ${skill.band[1]} | ${skill.name}: ${skill.description}`,
    )
    .join("\n");
}

/** A skill the model skipped or answered both ways stays untagged. */
function toSkillLevels({
  answers,
  skills,
}: {
  answers: readonly Answer[];
  skills: readonly SkillLevelsSkill[];
}): SkillLevel[] {
  return skills.flatMap((skill, index) => {
    const given = new Set(
      answers.filter((answer) => answer.id === toPromptId(index)).map((answer) => answer.level),
    );

    const [level] = given;

    if (given.size !== 1 || !level) {
      return [];
    }

    return [{ id: skill.id, level: level === "lower" ? skill.band[0] : skill.band[1] }];
  });
}

/** Places each skill at one of its band's two levels, so no answer falls outside the band. */
export async function classifySkillLevels(params: SkillLevelsParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const providerOptions = buildProviderOptions({
    fallbackModels,
    model,
    reasoning,
    serviceTier,
    useFallback,
  });

  const targetLanguageName = getPromptLanguageName({ language: params.targetLanguage });
  const systemPrompt = promptTemplate.replaceAll("{{TARGET_LANGUAGE}}", () => targetLanguageName);

  const userPrompt = `TARGET_LANGUAGE: ${targetLanguageName}
SKILLS:
${formatSkills(params.skills)}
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
    task: "skill-levels",
  });

  return {
    data: { levels: toSkillLevels({ answers: result.output.skills, skills: params.skills }) },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
