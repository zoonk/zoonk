import "server-only";
import { type CefrLevel } from "@zoonk/utils/cefr";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, type ServiceTier } from "../../provider-options";
import { getPromptLanguageName } from "../_utils/prompt-language";
import { runObjectTask } from "../_utils/run-object-task";
import promptTemplate from "./skill-levels.prompt.md";

/**
 * In the `skill-levels` eval, Luna at medium placed 96% of skills right for a fraction of what the
 * few more accurate models cost, and 90% at low (2 Dec 2026). Gemini Helium at low matched Neon for
 * a third of the price (21 Dec 2026).
 */
const defaultModel = "openai/gpt-6-luna";
const defaultReasoning: Reasoning = "medium";
const fallbackModels = [{ model: "google/gemini-helium", reasoning: "low" }] as const;

const ANSWER_MODES = {
  listen: "listening",
  read: "reading",
  talk: "spokenInteraction",
  write: "writing",
} as const;

const schema = z.object({
  skills: z.array(
    z.object({
      id: z.string(),
      level: z.enum(["lower", "upper"]),
      mode: z.enum(["talk", "listen", "read", "write"]),
    }),
  ),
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

export type SkillMainMode = (typeof ANSWER_MODES)[keyof typeof ANSWER_MODES];

export type SkillMode = { id: string; mode: SkillMainMode };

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

function findOnlyAnswer<Value>(
  answers: readonly Answer[],
  index: number,
  pick: (answer: Answer) => Value,
) {
  const given = new Set(
    answers.filter((answer) => answer.id === toPromptId(index)).map((answer) => pick(answer)),
  );

  const [value] = given;
  return given.size === 1 ? value : undefined;
}

function toSkillLevels({
  answers,
  skills,
}: {
  answers: readonly Answer[];
  skills: readonly SkillLevelsSkill[];
}): SkillLevel[] {
  return skills.flatMap((skill, index) => {
    const level = findOnlyAnswer(answers, index, (answer) => answer.level);

    return level
      ? [{ id: skill.id, level: level === "lower" ? skill.band[0] : skill.band[1] }]
      : [];
  });
}

function toSkillModes({
  answers,
  skills,
}: {
  answers: readonly Answer[];
  skills: readonly SkillLevelsSkill[];
}): SkillMode[] {
  return skills.flatMap((skill, index) => {
    const mode = findOnlyAnswer(answers, index, (answer) => answer.mode);
    return mode ? [{ id: skill.id, mode: ANSWER_MODES[mode] }] : [];
  });
}

export async function classifySkillLevels(params: SkillLevelsParams) {
  const {
    analytics,
    model = defaultModel,
    reasoning = defaultReasoning,
    serviceTier,
    useFallback = true,
  } = params;

  const targetLanguageName = getPromptLanguageName({ language: params.targetLanguage });
  const systemPrompt = promptTemplate.replaceAll("{{TARGET_LANGUAGE}}", () => targetLanguageName);

  const userPrompt = `TARGET_LANGUAGE: ${targetLanguageName}
SKILLS:
${formatSkills(params.skills)}
`;

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: true,
    model,
    reasoning,
    schema,
    serviceTier,
    systemPrompt,
    task: "skill-levels",
    useFallback,
    userPrompt,
  });

  return {
    data: {
      levels: toSkillLevels({ answers: result.output.skills, skills: params.skills }),
      modes: toSkillModes({ answers: result.output.skills, skills: params.skills }),
    },
    provenance,
    systemPrompt,
    usage: result.usage,
    userPrompt,
  };
}
