import "server-only";
import { type LearnerSkill, type Skill, db } from "@zoonk/db";
import { cacheTag } from "next/cache";
import { getLearnerModelCacheTag } from "../cache/tags";
import { type GoalSkillNode } from "./_utils/goal-skill-graph";
import { getLearnerScope } from "./_utils/learner-scope";
import { readGoalPlan } from "./_utils/read-goal-plan";
import { type SkillStatus, toSkillStatus } from "./_utils/skill-status";
import { getRequestInstant } from "./facts/request-instant";
import { getOwnedGoal } from "./get-owned-goal";

type SkillCard = SkillStatus &
  Pick<Skill, "description" | "example" | "name"> & {
    areaId: string;
    areaTitle: string;
    sectionTitle: string | null;
    skillId: string;
  };

export type CurrentUserSkills =
  | { skills: SkillCard[]; status: "ready" }
  | { status: "notFound" }
  | { status: "unauthorized" };

type SkillText = Pick<Skill, "description" | "example" | "id" | "name">;

function toCard({
  learnerSkill,
  node,
  now,
  skill,
}: {
  learnerSkill: LearnerSkill | undefined;
  node: GoalSkillNode;
  now: Date;
  skill: SkillText;
}): SkillCard {
  return {
    ...toSkillStatus({ learnerSkill, now }),
    areaId: node.areaId,
    areaTitle: node.areaTitle,
    description: skill.description,
    example: skill.example,
    name: skill.name,
    sectionTitle: node.sectionTitle,
    skillId: skill.id,
  };
}

async function loadGoalCards({
  goalId,
  now,
  userId,
}: {
  goalId: string;
  now: Date;
  userId: string;
}) {
  const { skills: nodes } = await readGoalPlan(goalId);
  const skillIds = nodes.map((node) => node.id);

  const [skills, learnerSkills] = await Promise.all([
    db.query.skills.findMany({
      columns: { description: true, example: true, id: true, name: true },
      where: { id: { in: [...skillIds] } },
    }),
    db.query.learnerSkills.findMany({ where: { skillId: { in: [...skillIds] }, userId } }),
  ]);

  return nodes.flatMap((node) => {
    const skill = skills.find((candidate) => candidate.id === node.id);
    const learnerSkill = learnerSkills.find((row) => row.skillId === node.id);

    return skill ? [toCard({ learnerSkill, node, now, skill })] : [];
  });
}

/** Every skill of the goal's plan in plan order, including New. */
export async function listCurrentUserSkills({
  goalId,
}: {
  goalId: string;
}): Promise<CurrentUserSkills> {
  "use cache: private";

  const learner = await getLearnerScope();

  if (!learner) {
    return { status: "unauthorized" };
  }

  const { userId } = learner;
  cacheTag(getLearnerModelCacheTag(userId));

  const owned = await getOwnedGoal(goalId);

  if (owned.status !== "ready") {
    return owned;
  }

  const now = await getRequestInstant();
  return { skills: await loadGoalCards({ goalId, now, userId }), status: "ready" };
}
