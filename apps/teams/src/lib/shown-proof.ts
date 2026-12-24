import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyPath } from "./company-paths";

/** Which records are shown: everything a law asks for in every year, unless somebody picked. */
export type ShownProof = { from?: string; to?: string; trainingIds?: string[] };

const YEAR = /^20\d{2}$/u;

type Query = Record<string, string[] | string | undefined>;

/** One training and one year, as the page's own address says them. */
export function readShown({ training, year }: Query): ShownProof {
  return {
    ...(typeof training === "string" && isUuid(training) && { trainingIds: [training] }),
    ...(typeof year === "string" &&
      YEAR.test(year) && { from: `${year}-01-01`, to: `${year}-12-31` }),
  };
}

function toQuery({ from, trainingIds = [] }: ShownProof): string {
  const [training] = trainingIds;

  const query = new URLSearchParams({
    ...(training && { training }),
    ...(from && { year: from.slice(0, "2027".length) }),
  }).toString();

  return query && `?${query}`;
}

export function getProofPath(company: string, shown: ShownProof): string {
  return getCompanyPath(company, `/required/inspector${toQuery(shown)}`);
}

/** The same records whole, on paper or in a file. */
export function getProofFilePath(company: string, shown: ShownProof): string {
  return getCompanyPath(company, `/proof${toQuery(shown)}`);
}
