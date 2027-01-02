const CHILD = /^\/children\/(?<id>[^/]+)/u;

/** What a page about one child has in place of what the rest of the app shows. */
export function pickByChild<One>(
  pathname: string | null,
  byChild: Partial<Record<string, One>>,
): One | undefined {
  const id = CHILD.exec(pathname ?? "")?.groups?.id;
  return id === undefined ? undefined : byChild[id];
}
