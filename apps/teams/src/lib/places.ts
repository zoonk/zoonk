import { type MyCompany } from "@zoonk/core/teams/company/my-companies";

/** The pages a company's sidebar lists, by their address after `/c/<company>`. */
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
 * Whose pages each person sees, in the sidebar's order. A page outside somebody's list answers them as one that
 * isn't there. What a page then shows is its own capability's to decide.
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

/** Whether how people do is theirs to see and what they learn theirs to give: a team's lead, or whoever runs it. */
export function leadsPeople({ leads, role }: Pick<MyCompany, "leads" | "role">): boolean {
  return leads || role === "runs" || role === "owns";
}
