import { getCompanyPath } from "./company-paths";

/** Everybody's own first month. */
export const MY_MONTH_PATH = "/first-month";

/** The first months a company has. */
export const PATHS_PATH = "/courses/path";

export function getPathPath(company: string, pathId: string): string {
  return getCompanyPath(company, `${PATHS_PATH}/${pathId}`);
}

/** Somebody's first month, for whoever leads them. */
export function getFirstMonthPath(company: string, personId: string): string {
  return getCompanyPath(company, `/people/${personId}/first-month`);
}
