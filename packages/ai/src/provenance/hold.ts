import { AsyncLocalStorage } from "node:async_hooks";

const currentHold = new AsyncLocalStorage<string>();

/** For an interactive call, whose tasks run right here: every call `work` makes is on the hold. */
export function runUnderHold<T>(holdId: string | null | undefined, work: () => T): T {
  return holdId ? currentHold.run(holdId, work) : work();
}

export function getCurrentHold(): string | undefined {
  return currentHold.getStore();
}
