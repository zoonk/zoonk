/** One's own page while it has no username yet. */
export const OWN_PAGE_PATH = "/page";

/** Where someone's page is, without a language. */
export function getPersonHref(username: string): string {
  return `/@${username}`;
}

export function getOwnSkillsHref(username: string | null): string {
  return `${username ? getPersonHref(username) : OWN_PAGE_PATH}/skills`;
}
