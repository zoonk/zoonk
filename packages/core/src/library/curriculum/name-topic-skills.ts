import "server-only";
import { type AiGenerationContext } from "@zoonk/ai/provenance/ai-generation-event";
import { nameTopicSkills } from "@zoonk/ai/tasks/plans/topic-skill-names";
import { type TopicNamedSkill } from "./uncovered-topic-skill";

/**
 * The skills the syllabus's topics got when no check taught them are named after their line ("in
 * una certa situazione e date certe premesse, stabilire se un’affermazione è vera o falsa"), which
 * the learner's plan shows as its lessons' title, so they're named the way a course catalog would.
 */
export async function nameUncoveredTopicSkills<
  Skill extends TopicNamedSkill,
  Graph extends { skills: Skill[] },
>({
  analytics,
  graph,
  language,
}: {
  analytics?: AiGenerationContext;
  graph: Graph;
  language: string;
}): Promise<Graph> {
  const named = graph.skills.filter((skill) => skill.namedFromTopic);

  if (named.length === 0) {
    return graph;
  }

  const { data } = await nameTopicSkills({
    analytics,
    language,
    topics: named.map((skill) => ({
      description: skill.description,
      name: skill.topics[0] ?? skill.name,
      subject: skill.area || null,
    })),
  });

  // A name the model left out would leave the plan showing the line: the step throws and runs again.
  if (data.length < named.length || data.some((name) => !name)) {
    throw new Error("A topic skill came back without a name.");
  }

  const names = new Map(named.map((skill, index) => [skill.key, data[index]]));

  return {
    ...graph,
    skills: graph.skills.map((skill) => {
      const name = names.get(skill.key);
      return skill.namedFromTopic ? { ...skill, ...name, namedFromTopic: false } : skill;
    }),
  };
}
