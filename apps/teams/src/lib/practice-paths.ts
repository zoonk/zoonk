import { getCompanyPath } from "./company-paths";

export function getColleaguePath(company: string): string {
  return getCompanyPath(company, "/practice/together");
}

export function getJoinPath({ code, company }: { code: string; company: string }): string {
  return getCompanyPath(company, `/together/${code}`);
}

export function getSituationPagePath({
  company,
  situationId,
}: {
  company: string;
  situationId: string;
}): string {
  return getCompanyPath(company, `/practice/situation/${situationId}`);
}
