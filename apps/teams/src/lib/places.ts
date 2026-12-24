import { type MyCompany } from "@zoonk/core/teams/company/my-companies";

export const PLACE_PATHS = {
  courses: "/courses",
  people: "/people",
  practice: "/practice",
  required: "/required",
  results: "/results",
  settings: "/settings",
  team: "/team",
  today: "",
} as const;

export type PlaceId = keyof typeof PLACE_PATHS;

const LEARNS = ["today", "courses", "practice"] as const satisfies readonly PlaceId[];

const RUNS = [
  "today",
  "people",
  "courses",
  "practice",
  "required",
  "results",
] as const satisfies readonly PlaceId[];

/**
 * A page outside somebody's list answers them as one that isn't there. What a page then shows is
 * its own capability's to decide.
 */
export function getPlaces({ leads, role }: Pick<MyCompany, "leads" | "role">): readonly PlaceId[] {
  if (role === "runs" || role === "owns") {
    return RUNS;
  }

  return leads ? [...LEARNS, "team"] : LEARNS;
}

export function hasSettings({ role }: Pick<MyCompany, "role">): boolean {
  return role === "runs" || role === "owns";
}

export function leadsPeople({ leads, role }: Pick<MyCompany, "leads" | "role">): boolean {
  return leads || role === "runs" || role === "owns";
}
