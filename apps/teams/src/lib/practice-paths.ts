import { getCompanyPath } from "./company-paths";

/** Where somebody picks what to practice with a colleague, or types the code a colleague shows them. */
export function getColleaguePath(company: string): string {
  return getCompanyPath(company, "/practice/together");
}

/** The other side of a colleague's practice. It's what the code on their screen opens. */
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
