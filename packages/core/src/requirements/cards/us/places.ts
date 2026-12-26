import { type RequirementPlace } from "../../requirement-contract";

export const CALIFORNIA: RequirementPlace = { country: "US", region: "CA" };
export const CHICAGO = { city: "Chicago", country: "US", region: "IL" } satisfies RequirementPlace;
export const WASHINGTON_DC: RequirementPlace = { country: "US", region: "DC" };
export const WASHINGTON_STATE: RequirementPlace = { country: "US", region: "WA" };
export const CONNECTICUT: RequirementPlace = { country: "US", region: "CT" };
export const DELAWARE: RequirementPlace = { country: "US", region: "DE" };
export const FLORIDA: RequirementPlace = { country: "US", region: "FL" };
export const ILLINOIS: RequirementPlace = { country: "US", region: "IL" };
export const MAINE: RequirementPlace = { country: "US", region: "ME" };
export const MARYLAND: RequirementPlace = { country: "US", region: "MD" };
export const MASSACHUSETTS: RequirementPlace = { country: "US", region: "MA" };
export const MINNESOTA: RequirementPlace = { country: "US", region: "MN" };
export const NEW_YORK: RequirementPlace = { country: "US", region: "NY" };
export const NEW_YORK_CITY = {
  city: "New York",
  country: "US",
  region: "NY",
} satisfies RequirementPlace;
export const OREGON: RequirementPlace = { country: "US", region: "OR" };
export const TEXAS: RequirementPlace = { country: "US", region: "TX" };
export const VIRGINIA: RequirementPlace = { country: "US", region: "VA" };

const STATES = [
  "AK",
  "AL",
  "AR",
  "AZ",
  "CA",
  "CO",
  "CT",
  "DC",
  "DE",
  "FL",
  "GA",
  "HI",
  "IA",
  "ID",
  "IL",
  "IN",
  "KS",
  "KY",
  "LA",
  "MA",
  "MD",
  "ME",
  "MI",
  "MN",
  "MO",
  "MS",
  "MT",
  "NC",
  "ND",
  "NE",
  "NH",
  "NJ",
  "NM",
  "NV",
  "NY",
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "US",
  "UT",
  "VA",
  "VT",
  "WA",
  "WI",
  "WV",
  "WY",
];

/** For a card on what may be asked where we read no law of the state's own. */
export function listOtherStates(...known: readonly string[]): RequirementPlace[] {
  return STATES.filter((region) => !known.includes(region)).map((region) => ({
    country: "US",
    region,
  }));
}

/** Every state without a harassment training law of its own for most companies, and D.C. */
export const STATES_WITHOUT_HARASSMENT_TRAINING = listOtherStates(
  "CA",
  "CT",
  "DE",
  "IL",
  "ME",
  "NY",
);
