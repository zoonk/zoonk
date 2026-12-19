import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import {
  type TopicNamedSkill,
  hasTopicNamedSkills,
} from "@zoonk/core/library/curriculum/uncovered-topic-skill";
import { nameTopicSkillsStep } from "./steps/goal-curriculum-steps";

/** A coverage check's topic skills get their names before twins merge and skills save. */
export async function nameTopicSkills<Graph extends { skills: TopicNamedSkill[] }>(input: {
  analytics?: AiGenerationContext;
  graph: Graph;
  language: string;
}): Promise<Graph> {
  return hasTopicNamedSkills(input.graph) ? nameTopicSkillsStep(input) : input.graph;
}
