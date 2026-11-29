type Teardown = () => Promise<void>;
type SharedSetup = { pending: Promise<Teardown>; users: number };

declare global {
  var zoonkSharedGlobalSetups: Map<string, SharedSetup> | undefined;
}

/**
 * Vitest runs a project's `globalSetup` only when that project has a test to run, and runs it once
 * per project. Every project that needs the database lists this setup, so a run that selects only
 * unit tests skips it, and a run that selects several database projects does it once and tears it
 * down after the last of them.
 */
export function oncePerRun(name: string, setup: () => Promise<Teardown>): () => Promise<Teardown> {
  return async () => {
    globalThis.zoonkSharedGlobalSetups ??= new Map();
    const setups = globalThis.zoonkSharedGlobalSetups;
    const shared = setups.get(name) ?? { pending: setup(), users: 0 };

    setups.set(name, shared);
    shared.users += 1;

    // A watch session that reruns after a failed setup tries again instead of reusing the failure.
    const teardown = await shared.pending.catch((error: unknown) => {
      setups.delete(name);
      throw error;
    });

    return async () => {
      shared.users -= 1;

      if (shared.users === 0) {
        setups.delete(name);
        await teardown();
      }
    };
  };
}
