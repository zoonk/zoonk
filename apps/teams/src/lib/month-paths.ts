import { getCompanyPath } from "./company-paths";

export const MY_MONTH_PATH = "/first-month";

export const PATHS_PATH = "/courses/path";

export function getPathPath(company: string, pathId: string): string {
  return getCompanyPath(company, `${PATHS_PATH}/${pathId}`);
}

export function getFirstMonthPath(company: string, personId: string): string {
  return getCompanyPath(company, `/people/${personId}/first-month`);
}
