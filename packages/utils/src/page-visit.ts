export const LEFT = Symbol("left");

let next = Promise.withResolvers<typeof LEFT>();
const listeners = new Set<() => void>();

export function onNavigationStart(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Called by the host's onRouterTransitionStart, before React can hide the old page. */
export function noteNavigationStart(): void {
  next.resolve(LEFT);
  next = Promise.withResolvers();

  for (const listener of listeners) {
    listener();
  }
}

/**
 * React waits for every async action before committing a navigation. Release its wait when
 * navigation starts, leaving the request itself to finish. Only the visit that sent it may
 * act on the answer, even when Back restores the very same page.
 */
export function untilNavigation<T>(request: Promise<T>): Promise<T | typeof LEFT> {
  return Promise.race([next.promise, request]);
}

export function currentVisit() {
  const visit = next;
  return () => visit === next;
}
