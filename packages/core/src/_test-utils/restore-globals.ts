import { afterEach, vi } from "vitest";

export function restoreGlobalsAfterEach(): void {
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
}
