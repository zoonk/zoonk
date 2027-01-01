import { toQuery } from "./to-query";

/** One school of a town, as the town's office sees it, by a test it gave or by every day. */
export function getTownSchoolPath(schoolId: string, source?: string) {
  return `/schools/${schoolId}${source ? (`?show=${source}` as const) : ""}` as const;
}

/** The same by how much its students do, a month at a time. */
export function getTownSchoolUsePath(schoolId: string, month?: string) {
  return `/schools/${schoolId}${toQuery({ month, show: "use" })}` as const;
}

export const SCHOOLS_PATH = "/schools";
export const ADD_SCHOOLS_PATH = "/schools/add";
export const TOWN_AGREEMENT_PATH = "/schools/agreement";

/** Who runs each school nobody is in yet, or that one alone. */
export function getInviteLeadersPath(schoolId?: string) {
  return `/schools/invite${schoolId ? (`?school=${schoolId}` as const) : ""}` as const;
}

/** The town of a school: the one it's in, and the ones that asked. */
export function getOwnTownPath(schoolId?: string) {
  return `/settings/town${schoolId ? (`?school=${schoolId}` as const) : ""}` as const;
}
