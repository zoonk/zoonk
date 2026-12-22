const DASHBOARD = /^(?:\/[a-z]{2})?\/dashboard(?:[/?]|$)/u;

/** The team's own side of a site, which speaks each person's language and has none of its customers' tools. */
export function isDashboardPath(path: string): boolean {
  return DASHBOARD.test(path);
}
