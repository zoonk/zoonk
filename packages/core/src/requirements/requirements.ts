import { brHarassment } from "./cards/br/harassment";
import { deEqualTreatment } from "./cards/de/equal-treatment";
import { esLgbtiEquality } from "./cards/es/lgbti-equality";
import { esSexualViolence } from "./cards/es/sexual-violence";
import { euAiAtWork } from "./cards/eu/ai-at-work";
import { euAiHiring } from "./cards/eu/ai-hiring";
import { euCorruption } from "./cards/eu/corruption";
import { euCyberDirectors } from "./cards/eu/cyber-directors";
import { euOfficeSafety } from "./cards/eu/office-safety";
import { euPersonalData } from "./cards/eu/personal-data";
import { euPhishing } from "./cards/eu/phishing";
import { type Requirement } from "./requirement-contract";

/** In each place, the ones most companies need come first. */
export const requirements: readonly Requirement[] = [
  brHarassment,
  euAiAtWork,
  euPersonalData,
  euPhishing,
  esSexualViolence,
  esLgbtiEquality,
  deEqualTreatment,
  euCyberDirectors,
  euAiHiring,
  euCorruption,
  euOfficeSafety,
];

export function findRequirement(id: string): Requirement | null {
  return requirements.find((requirement) => requirement.id === id) ?? null;
}
