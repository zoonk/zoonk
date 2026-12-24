import "server-only";
import { cacheAdminData } from "@/data/_utils/admin-data-cache";
import { type Skill, prisma, related } from "@zoonk/db";

/** Upper bound on skills per side, so a hub skill can't render hundreds of rows. */
const MAX_GRAPH_SKILLS = 60;

const GRAPH_SKILL_COLUMNS = ["id", "level", "mergedIntoId", "name"] as const;

export type GraphSkill = Pick<Skill, (typeof GRAPH_SKILL_COLUMNS)[number]>;

const cachedGetSkillGraph = cacheAdminData(async (skillId: string) => {
  const [prerequisiteEdges, dependentEdges] = await Promise.all([
    prisma.orm.public.SkillPrerequisite.where({ skillId })
      .orderBy((edge) => edge.prerequisite.name.asc())
      .limit(MAX_GRAPH_SKILLS)
      .select("prerequisiteId")
      .include("prerequisite", (skill) => skill.select(...GRAPH_SKILL_COLUMNS))
      .all(),
    prisma.orm.public.SkillPrerequisite.where({ prerequisiteId: skillId })
      .orderBy((edge) => edge.skill.name.asc())
      .limit(MAX_GRAPH_SKILLS)
      .select("skillId")
      .include("skill", (skill) => skill.select(...GRAPH_SKILL_COLUMNS))
      .all(),
  ]);

  return {
    dependents: dependentEdges.map((edge) => related(edge.skill)),
    prerequisites: prerequisiteEdges.map((edge) => related(edge.prerequisite)),
  };
});

/** The skills learned right before this one and right after it. */
export async function getSkillGraph(skillId: string) {
  return cachedGetSkillGraph(skillId);
}
