import "server-only";
import { z } from "zod";
import { type AiGenerationContext } from "../../provenance/ai-generation-event";
import { type Reasoning, taskServiceTier } from "../../provider-options";
import { runObjectTask } from "../_utils/run-object-task";
import { formatSkillBullets } from "../_utils/skill-bullets";
import systemPrompt from "./pick-law-articles.prompt.md";

const defaultModel = "openai/gpt-6-luna";
const fallbackModels = ["anthropic/claude-haiku-5.5"] as const;

const schema = z.object({ articles: z.array(z.number().int()) });

export type PickLawArticlesParams = {
  /** The course and chapter it belongs to, which can name the part of the law it covers. */
  chapter: string;
  description: string;
  /** One line per article, numbered from 1. */
  index: string;
  /** Built for one learner's own goal, so its titles may hold their words. */
  isPrivate: boolean;
  law: string;
  skills: string[];
  model?: string;
  reasoning?: Reasoning;
  useFallback?: boolean;
  analytics?: AiGenerationContext;
};

/** Line numbers of the index, the most central first. Callers drop any it doesn't have. */
export async function pickLawArticles(params: PickLawArticlesParams) {
  const { analytics, isPrivate, model = defaultModel, reasoning, useFallback = true } = params;

  const userPrompt = [
    `LAW: ${params.law}`,
    `CHAPTER: ${params.chapter}`,
    `SKILLS: ${formatSkillBullets(params.skills)}`,
    `DESCRIPTION: ${params.description}`,
    `INDEX:\n${params.index}`,
  ].join("\n");

  const { provenance, result } = await runObjectTask({
    analytics,
    fallbackModels,
    libraryInput: !isPrivate,
    model,
    reasoning,
    schema,
    serviceTier: taskServiceTier("pick-law-articles"),
    systemPrompt,
    task: "pick-law-articles",
    useFallback,
    userPrompt,
  });

  return { data: result.output, provenance, systemPrompt, usage: result.usage, userPrompt };
}
