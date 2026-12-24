import { type RequirementPlace } from "../../requirement-contract";

export const CALIFORNIA: RequirementPlace = { country: "US", region: "CA" };
export const CHICAGO: RequirementPlace = { city: "Chicago", country: "US", region: "IL" };
export const CONNECTICUT: RequirementPlace = { country: "US", region: "CT" };
export const DELAWARE: RequirementPlace = { country: "US", region: "DE" };
export const ILLINOIS: RequirementPlace = { country: "US", region: "IL" };
export const MAINE: RequirementPlace = { country: "US", region: "ME" };
export const MASSACHUSETTS: RequirementPlace = { country: "US", region: "MA" };
export const NEW_YORK: RequirementPlace = { country: "US", region: "NY" };
export const NEW_YORK_CITY: RequirementPlace = { city: "New York", country: "US", region: "NY" };

/** Every state without a harassment training law of its own for most companies, and D.C. */
export const STATES_WITHOUT_HARASSMENT_TRAINING: RequirementPlace[] = [
  "AK",
  "AL",
  "AR",
  "AZ",
  "CO",
  "DC",
  "FL",
  "GA",
  "HI",
  "IA",
  "ID",
  "IN",
  "KS",
  "KY",
  "LA",
  "MA",
  "MD",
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
  "OH",
  "OK",
  "OR",
  "PA",
  "RI",
  "SC",
  "SD",
  "TN",
  "TX",
  "UT",
  "VA",
  "VT",
  "WA",
  "WI",
  "WV",
  "WY",
].map((region) => ({ country: "US", region }));
