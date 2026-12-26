import { isUuid } from "@zoonk/utils/uuid";
import { getCompanyPath } from "./company-paths";

export type ShownProof = {
  from?: string;
  /** Of one team's people. */
  groupId?: string;
  /** One kept by its own name. */
  looseTitle?: string;
  to?: string;
  trainingIds?: string[];
};

const YEAR = /^20\d{2}$/u;

type Query = Record<string, string[] | string | undefined>;

export function readShown({ named, team, training, year }: Query): ShownProof {
  return {
    ...(typeof named === "string" && named.trim() !== "" && { looseTitle: named }),
    ...(typeof team === "string" && isUuid(team) && { groupId: team }),
    ...(typeof training === "string" && isUuid(training) && { trainingIds: [training] }),
    ...(typeof year === "string" &&
      YEAR.test(year) && { from: `${year}-01-01`, to: `${year}-12-31` }),
  };
}

function toQuery({ from, groupId, looseTitle, trainingIds = [] }: ShownProof): string {
  const [training] = trainingIds;

  const query = new URLSearchParams({
    ...(training && { training }),
    ...(looseTitle && { named: looseTitle }),
    ...(groupId && { team: groupId }),
    ...(from && { year: from.slice(0, "2027".length) }),
  }).toString();

  return query && `?${query}`;
}

export function getProofPath(company: string, shown: ShownProof): string {
  return getCompanyPath(company, `/required/inspector${toQuery(shown)}`);
}

export function getProofFilePath(company: string, shown: ShownProof): string {
  return getCompanyPath(company, `/proof${toQuery(shown)}`);
}
