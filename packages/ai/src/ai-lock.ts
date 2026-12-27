import { AsyncLocalStorage } from "node:async_hooks";

/**
 * What a school's code may send to a model right now: nothing, work that holds nothing about a
 * student, or work about one student whose school, country and family allow it.
 */
export type AiLock =
  | { allows: "nothing" }
  | {
      allows: "content" | "student";
      /** Hears what each call came to. Null when nobody can say. */
      onCost: (costUsd: number | null) => void;
      schoolId: string;
    };

export type AiExit = "azure" | "gateway" | "live" | "openai";

type AiExitWatcher = (exit: AiExit) => void;

declare global {
  /**
   * Next.js bundles instrumentation, routes and workflow steps separately, so a lock kept in a
   * module variable could be set in one bundle and read, open, in another.
   */
  var zoonkAiLock:
    | { byDefault?: AiLock; current: AsyncLocalStorage<AiLock>; watchers: Set<AiExitWatcher> }
    | undefined;
}

function lockState() {
  globalThis.zoonkAiLock ??= { current: new AsyncLocalStorage(), watchers: new Set() };
  return globalThis.zoonkAiLock;
}

const CLOSED: AiLock = { allows: "nothing" };

/** Undefined outside a school's code, where every call goes out as it always has. */
export function getAiLock(): AiLock | undefined {
  const { byDefault, current } = lockState();
  return current.getStore() ?? byDefault;
}

/** Every call `work` makes is refused before it leaves the server, unless something inside opens it. */
export function runWithAiClosed<T>(work: () => T): T {
  return lockState().current.run(CLOSED, work);
}

/**
 * Only `askForSchool` in core may call this: it decides from what is saved, never from what a
 * caller says, and counts what every call inside costs.
 */
export function runWithAiOpen<T>(lock: Exclude<AiLock, { allows: "nothing" }>, work: () => T): T {
  return lockState().current.run(lock, work);
}

/** For a server that runs only a school's code, so work nobody wrapped is closed too. */
export function closeAiByDefault(): void {
  lockState().byDefault = CLOSED;
}

/** Tells whoever opened the lock what a call cost. Nothing outside a school's code. */
export function meterAiCost(costUsd: number | null): void {
  const lock = getAiLock();

  if (lock && lock.allows !== "nothing") {
    lock.onCost(costUsd);
  }
}

export function announceAiExit(exit: AiExit): void {
  lockState().watchers.forEach((watcher) => watcher(exit));
}

/**
 * Hears every call that reaches an exit, refused ones included. Returns how to stop.
 * @lintignore Only tests listen, to prove that nothing went to a model.
 */
export function watchAiExits(watcher: AiExitWatcher): () => void {
  const { watchers } = lockState();
  watchers.add(watcher);
  return () => watchers.delete(watcher);
}
