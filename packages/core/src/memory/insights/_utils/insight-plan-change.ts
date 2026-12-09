import "server-only";
import { proposePathChange } from "../../../plans/path/edit-path";
import { proposePlanChange } from "../../../plans/propose-plan-change";
import { type PrerequisiteGap } from "./prerequisite-gaps";

export type InsightPlanChange = { planChangeId: string; planChangeStatus: "applied" | "proposed" };

export async function proposeInsightGap({
  gap,
  goalId,
  provenance,
  reason,
  setId,
}: {
  gap: PrerequisiteGap;
  goalId: string;
  provenance: { generatedAt: Date; model: string; promptVersion: string; runId: string };
  reason: string;
  setId?: string;
}): Promise<InsightPlanChange | null> {
  const propose = setId ? proposePathChange : proposePlanChange;

  const result = await propose({
    goalId,
    operations: [
      {
        kind: "addSkills",
        skills: gap.skills.map((skill) => ({
          area: null,
          beforeSkillId: gap.beforeSkill.id,
          lessons: skill.lessons,
          name: skill.name,
          skillId: skill.id,
        })),
      },
    ],
    provenance,
    reason,
    source: "memory",
  });

  if (result.status !== "applied" && result.status !== "proposed") {
    return null;
  }

  return { planChangeId: result.changeId, planChangeStatus: result.status };
}
