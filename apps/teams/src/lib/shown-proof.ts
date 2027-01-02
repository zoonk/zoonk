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

/** A page of the file with everything that was kept, before what it shows. */
const EVERYTHING = "everything";

/**
 * What an address shows, each choice as its name and its value: `/training/<id>/year/2026`. Null where one can't be
 * read, since without it the file would show more than it was asked for.
 */
export function readShown(parts: readonly string[] = []): ShownProof | null {
  const names = parts.filter((_, index) => index % 2 === 0);

  const { named, team, training, year, ...others }: Record<string, string | undefined> =
    Object.fromEntries(
      names.map((name, index) => [name, decodeURIComponent(parts[index * 2 + 1] ?? "")]),
    );

  const isRead =
    Object.keys(others).length === 0 &&
    named?.trim() !== "" &&
    [team, training].every((id) => id === undefined || isUuid(id)) &&
    (year === undefined || YEAR.test(year));

  return isRead
    ? {
        ...(named && { looseTitle: named }),
        ...(team && { groupId: team }),
        ...(training && { trainingIds: [training] }),
        ...(year && { from: `${year}-01-01`, to: `${year}-12-31` }),
      }
    : null;
}

function toPath({ from, groupId, looseTitle, trainingIds = [] }: ShownProof): string {
  const [training] = trainingIds;

  return [
    training && `/training/${training}`,
    looseTitle && `/named/${encodeURIComponent(looseTitle)}`,
    groupId && `/team/${groupId}`,
    from && `/year/${from.slice(0, "2027".length)}`,
  ]
    .filter(Boolean)
    .join("");
}

export function getProofPath(company: string, shown: ShownProof): string {
  return getCompanyPath(company, `/required/inspector${toPath(shown)}`);
}

/** To print. `isWhole`: with everything that was kept, and not the list alone. */
export function getProofFilePath({
  company,
  isWhole = false,
  shown,
}: {
  company: string;
  isWhole?: boolean;
  shown: ShownProof;
}): string {
  return getCompanyPath(company, `/proof${isWhole ? `/${EVERYTHING}` : ""}${toPath(shown)}`);
}

export function readProofFile(parts: readonly string[] = []): {
  isWhole: boolean;
  shown: ShownProof | null;
} {
  const isWhole = parts[0] === EVERYTHING;
  return { isWhole, shown: readShown(isWhole ? parts.slice(1) : parts) };
}

/** What whoever opened a link for an inspector sees. */
export function getInspectPath(token: string, { isWhole }: { isWhole: boolean }): string {
  return `/inspect/${token}${isWhole ? `/${EVERYTHING}` : ""}`;
}
