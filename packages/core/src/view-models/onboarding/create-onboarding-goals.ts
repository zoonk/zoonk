import "server-only";
import { createPathGoals } from "../../goals/create-goals";

export function createPathOnboardingGoals(input: Parameters<typeof createPathGoals>[0]) {
  return createPathGoals(input);
}
