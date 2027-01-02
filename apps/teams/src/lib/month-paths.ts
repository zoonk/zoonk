import { getCompanyPath } from "./company-paths";

export function getPathPath(company: string, pathId: string): string {
  return getCompanyPath(company, `/courses/path/${pathId}`);
}
