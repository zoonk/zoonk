import { brHarassment } from "./cards/br/harassment";
import { type Requirement } from "./requirement-contract";

export const requirements: readonly Requirement[] = [brHarassment];

export function findRequirement(id: string): Requirement | null {
  return requirements.find((requirement) => requirement.id === id) ?? null;
}
