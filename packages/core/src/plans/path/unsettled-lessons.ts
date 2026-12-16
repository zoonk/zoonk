import { getSettledSkillIds } from "./settled-skills";

export function getFullySettledSkillIds(
  input: Parameters<typeof getSettledSkillIds>[0],
): Set<string> {
  const settled = getSettledSkillIds(input);

  for (const item of input.items) {
    if (item.kind === "lesson" && item.status === "todo" && item.skillId) {
      settled.delete(item.skillId);
    }
  }

  return settled;
}
