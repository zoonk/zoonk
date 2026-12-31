import { type MyCompany } from "@zoonk/core/teams/company/my-companies";

export const PLACE_PATHS = {
  courses: "/courses",
  home: "",
  people: "/people",
  practice: "/practice",
  required: "/required",
  settings: "/settings",
  team: "/team",
} as const;

export type PlaceId = keyof typeof PLACE_PATHS;

const LEARNS = ["home", "practice"] as const satisfies readonly PlaceId[];
const WRITES = ["home", "courses", "practice"] as const satisfies readonly PlaceId[];
const LEADS = [...WRITES, "team"] as const satisfies readonly PlaceId[];

const RUNS = [...WRITES, "required", "people"] as const satisfies readonly PlaceId[];

/**
 * A page outside somebody's list answers them as one that isn't there. What a page then shows is
 * its own capability's to decide.
 */
export function getPlaces({ leads, role }: Pick<MyCompany, "leads" | "role">): readonly PlaceId[] {
  if (runsCompany({ role })) {
    return RUNS;
  }

  if (leads) {
    return LEADS;
  }

  return role === "writes" ? WRITES : LEARNS;
}

export function runsCompany({ role }: Pick<MyCompany, "role">): boolean {
  return role === "runs" || role === "owns";
}

export function leadsPeople({ leads, role }: Pick<MyCompany, "leads" | "role">): boolean {
  return leads || runsCompany({ role });
}
