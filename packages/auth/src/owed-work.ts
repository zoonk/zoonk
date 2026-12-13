import { safeAsync } from "@zoonk/utils/error";

type OwedWorkStarter = (userId: string) => Promise<void>;

declare global {
  /** Next.js bundles instrumentation and routes separately, so a module variable set in `register()` isn't the one routes read. */
  var zoonkOwedWorkStarter: OwedWorkStarter | undefined;
}

/** Core starts owed work and depends on this package, so a link can't start it itself. */
export function registerOwedWorkStarter(starter: OwedWorkStarter): void {
  globalThis.zoonkOwedWorkStarter = starter;
}

/** A failed start leaves the work for the learner's next write or the daily sweep, so it never fails a sign-in. */
export async function startOwedWork(userId: string): Promise<void> {
  const starter = globalThis.zoonkOwedWorkStarter;

  if (!starter) {
    return;
  }

  await safeAsync(() => starter(userId));
}
