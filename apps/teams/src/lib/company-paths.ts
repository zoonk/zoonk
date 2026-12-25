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
