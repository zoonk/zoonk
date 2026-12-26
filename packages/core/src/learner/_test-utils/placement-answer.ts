import { type PlacementEvidence } from "../placement/placement-beliefs";

export function answer(
  skillId: string,
  outcome: PlacementEvidence["outcome"],
  format: PlacementEvidence["format"] = "multipleChoice",
): PlacementEvidence {
  return {
    ...(format === "multipleChoice" && { content: { options: ["a", "b", "c", "d"], select: 1 } }),
    format,
    outcome,
    skillId,
  };
}
