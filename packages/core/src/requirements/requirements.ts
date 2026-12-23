import { brHarassment } from "./cards/br/harassment";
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
