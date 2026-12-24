export const MY_COMPANY_PATH = "/c";

export const NEW_COMPANY_PATH = "/new";

export const WAITING_PATH = "/waiting";

/** Goes after a company's address. */
export const FIRST_PATH = "/first";

export const LAST_COMPANY_COOKIE = "teams-company";

export function getCompanyPath(address: string, path = ""): string {
  return `${MY_COMPANY_PATH}/${address}${path}`;
}
