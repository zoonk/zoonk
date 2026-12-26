export const MY_COMPANY_PATH = "/c";

export const NEW_COMPANY_PATH = "/new";

export const WAITING_PATH = "/waiting";

export const WAITS_FOR_PARAM = "company";

/** The page for one company alone, which opens that one once it lets them in, whatever they used last. */
export function getWaitingPath(companyId: string): string {
  return `${WAITING_PATH}?${WAITS_FOR_PARAM}=${companyId}`;
}

/** Goes after a company's address. */
export const FIRST_PATH = "/first";

export const LAST_COMPANY_COOKIE = "teams-company";

export function getCompanyPath(address: string, path = ""): string {
  return `${MY_COMPANY_PATH}/${address}${path}`;
}

/** Where somebody a company let in by a press is led to: the page they came for, or their first course. */
export const NEXT_PARAM = "next";

/** Only a page of that company's, since the address may have been written by anybody. */
export function getPathNext(address: string, next: unknown): string {
  const company = getCompanyPath(address);

  return typeof next === "string" && (next === company || next.startsWith(`${company}/`))
    ? next
    : getCompanyPath(address, FIRST_PATH);
}

const DOOR_PATH = "/enter";

/** In front of a company's page, for whoever isn't in yet and has a way in. */
export function getDoorPath(address: string, next: string): string {
  return `${DOOR_PATH}/${address}?${NEXT_PARAM}=${encodeURIComponent(next)}`;
}
