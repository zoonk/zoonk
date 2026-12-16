import { type PlacementSkill } from "./placement-graph";

export const PLACEMENT_CONFIDENCE = 0.8;

/** A missed skill stays in the plan but does not rule out knowing later skills. */
export type SkillPlacementStatus =
  | "claimed"
  | "inferred"
  | "known"
  | "missed"
  | "unknown"
  | "unsure";

/** Missing skills are unsure. */
export type SkillStatuses = ReadonlyMap<string, SkillPlacementStatus>;

export function getSkillPlacementStatus(
  belief: number | undefined,
): "known" | "unknown" | "unsure" {
  if (belief === undefined) {
    return "unsure";
  }

  if (belief >= PLACEMENT_CONFIDENCE) {
    return "known";
  }

  return belief <= 1 - PLACEMENT_CONFIDENCE ? "unknown" : "unsure";
}

export function statusOf({ skill, statuses }: { skill: PlacementSkill; statuses: SkillStatuses }) {
  return statuses.get(skill.id) ?? "unsure";
}

export function isOpen(status: SkillPlacementStatus): boolean {
  return status === "claimed" || status === "inferred" || status === "unsure";
}
