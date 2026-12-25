import "server-only";
import { requireAdminRouteAccess } from "@/lib/admin-guard";
import { type Skill, db } from "@zoonk/db";

/** Upper bound on skills per side, so a hub skill can't render hundreds of rows. */
const MAX_GRAPH_SKILLS = 60;

const graphSkillSelect = {
  columns: { id: true, level: true, mergedIntoId: true, name: true },
} as const;

export type GraphSkill = Pick<Skill, "id" | "level" | "mergedIntoId" | "name">;

/** The skills learned right before this one and right after it. */
export async function getSkillGraph(skillId: string) {
  "use cache: private";
  await requireAdminRouteAccess();

  const [prerequisiteEdges, dependentEdges] = await Promise.all([
    db.query.skillPrerequisites.findMany({
      columns: {},
      limit: MAX_GRAPH_SKILLS,
      orderBy: { prerequisite: { name: "asc" } },
      where: { skillId },
      with: { prerequisite: { ...graphSkillSelect } },
    }),
    db.query.skillPrerequisites.findMany({
      columns: {},
      limit: MAX_GRAPH_SKILLS,
      orderBy: { skill: { name: "asc" } },
      where: { prerequisiteId: skillId },
      with: { skill: { ...graphSkillSelect } },
    }),
  ]);

  return {
    dependents: dependentEdges.map((edge) => edge.skill),
    prerequisites: prerequisiteEdges.map((edge) => edge.prerequisite),
  };
}
