import { afterEach, describe, expect, it, vi } from "vitest";
import { isProcessRunning } from "./process";

describe(isProcessRunning, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it.each([
    { code: "EPERM", running: true },
    { code: "ESRCH", running: false },
  ])("reads $code as running: $running", ({ code, running }) => {
    vi.spyOn(process, "kill").mockImplementation(() => {
      throw Object.assign(new Error(code), { code });
    });

    expect(isProcessRunning(1)).toBe(running);
  });
});
