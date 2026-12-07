import { after } from "next/server";
import { vi } from "vitest";

/** `after` runs its work once the response is sent: here, in order, when the test calls the returned flush. */
export function runDeferredWork(): () => Promise<void> {
  const pending: Parameters<typeof after>[0][] = [];

  vi.mocked(after).mockImplementation((task) => {
    pending.push(task);
  });

  return async () => {
    for (const task of pending.splice(0)) {
      // oxlint-disable-next-line no-await-in-loop -- Each request's work ends before the next one's.
      await (typeof task === "function" ? task() : task);
    }
  };
}
