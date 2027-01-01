import { getCompanyPath } from "./company-paths";

export const PATHS_PATH = "/courses/path";

export function getPathPath(company: string, pathId: string): string {
  return getCompanyPath(company, `${PATHS_PATH}/${pathId}`);
}
