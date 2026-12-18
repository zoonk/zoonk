import { type GoalLensView } from "../../profile/lens/lens-contract";

const worlds = new Set([
  "football",
  "machine learning",
  "basketball",
  "cooking",
  "music",
  "gardening",
  "photography",
  "chess",
  "running",
  "cycling",
  "baseball",
  "tennis",
  "swimming",
  "dance",
  "farming",
  "astronomy",
  "fashion",
  "travel",
  "robotics",
  "programming",
  "video games",
  "architecture",
  "art",
  "design",
  "finance",
  "biology",
  "chemistry",
  "physics",
  "soccer",
  "futebol",
  "fútbol",
  "aprendizado de máquina",
  "aprendizaje automático",
]);

export function getWorld(lens: GoalLensView) {
  const names = lens.world.map((entry) => entry.value.toLowerCase().trim());
  return names.find((name) => worlds.has(name));
}
