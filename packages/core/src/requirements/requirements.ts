import { brAiAtWork } from "./cards/br/ai-at-work";
import { brCallCenter } from "./cards/br/call-center";
import { brCheckout } from "./cards/br/checkout";
import { brCipa } from "./cards/br/cipa";
import { brCorruption } from "./cards/br/corruption";
import { brFood } from "./cards/br/food";
import { brHarassment } from "./cards/br/harassment";
import { brMachines } from "./cards/br/machines";
import { brPersonalData } from "./cards/br/personal-data";
import { brPhishing } from "./cards/br/phishing";
import { brPreventiveHealth } from "./cards/br/preventive-health";
import { brProtectiveEquipment } from "./cards/br/protective-equipment";
import { brSafetyBasics } from "./cards/br/safety-basics";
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
import { gbAiAtWork } from "./cards/gb/ai-at-work";
import { gbBribery } from "./cards/gb/bribery";
import { gbDataProtection } from "./cards/gb/data-protection";
import { gbEquality } from "./cards/gb/equality";
import { gbFire } from "./cards/gb/fire";
import { gbFraud } from "./cards/gb/fraud";
import { gbHarassment } from "./cards/gb/harassment";
import { gbPhishing } from "./cards/gb/phishing";
import { gbSafetyBasics } from "./cards/gb/safety-basics";
import { gbScreens } from "./cards/gb/screens";
import { usAiAtWork } from "./cards/us/ai-at-work";
import { usCustomerData } from "./cards/us/customer-data";
import { usHarassmentConnecticutDelawareMaine } from "./cards/us/harassment-connecticut-delaware-maine";
import { usHarassmentIllinois } from "./cards/us/harassment-illinois";
import { usHarassmentNewYork } from "./cards/us/harassment-new-york";
import { usHarassmentOtherStates } from "./cards/us/harassment-other-states";
import { usHealthPrivacy } from "./cards/us/health-privacy";
import { usPhishingCards } from "./cards/us/phishing-cards";
import { usShopViolenceNewYork } from "./cards/us/shop-violence-new-york";
import { usWorkViolenceCalifornia } from "./cards/us/work-violence-california";
import { type Requirement } from "./requirement-contract";

/** In each place, the ones most companies need come first. */
export const requirements: readonly Requirement[] = [
  brHarassment,
  brPersonalData,
  brPhishing,
  brAiAtWork,
  brSafetyBasics,
  brProtectiveEquipment,
  brMachines,
  brCipa,
  brCallCenter,
  brCheckout,
  brCorruption,
  brFood,
  brPreventiveHealth,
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
  usHarassmentNewYork,
  usHarassmentIllinois,
  usHarassmentConnecticutDelawareMaine,
  usHarassmentOtherStates,
  usShopViolenceNewYork,
  usWorkViolenceCalifornia,
  usPhishingCards,
  usHealthPrivacy,
  usCustomerData,
  usAiAtWork,
  gbHarassment,
  gbDataProtection,
  gbPhishing,
  gbFire,
  gbEquality,
  gbFraud,
  gbBribery,
  gbSafetyBasics,
  gbScreens,
  gbAiAtWork,
];

export function findRequirement(id: string): Requirement | null {
  return requirements.find((requirement) => requirement.id === id) ?? null;
}
