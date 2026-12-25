import { type SkillGraph } from "../_utils/normalize-skill-graph";

type GraphSkill = SkillGraph["skills"][number];

export function graphSkill(
  overrides: Partial<GraphSkill> & { key: string; name: string },
): GraphSkill {
  return {
    area: "Língua Portuguesa",
    course: "portugues",
    description: `${overrides.name}.`,
    estimatedLessons: 3,
    examWeight: 3,
    level: "intermediate",
    outcome: false,
    phase: 1,
    prerequisites: [],
    topics: [],
    ...overrides,
  };
}
