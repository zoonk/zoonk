/** Leads to the company somebody opened last, or to their only one. */
export const MY_COMPANY_PATH = "/c";

/** Where somebody opens a company for their team. */
export const NEW_COMPANY_PATH = "/new";

/** What somebody waits for before a company opens: a yes, their first day or its plan. */
export const WAITING_PATH = "/waiting";

/** After a company's address: opens the first lesson that's already theirs, or their Today. */
export const FIRST_PATH = "/first";

/** The address of the company opened last, which only decides where `MY_COMPANY_PATH` leads. */
export const LAST_COMPANY_COOKIE = "teams-company";

/** A page of a company: `getCompanyPath("finch-home", "/people")`. */
export function getCompanyPath(address: string, path = ""): string {
  return `${MY_COMPANY_PATH}/${address}${path}`;
}
