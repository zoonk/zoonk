import { afterEach, describe, expect, it, vi } from "vitest";
import { isProcessRunning } from "./process";

function failWith(code: string) {
  vi.spyOn(process, "kill").mockImplementation(() => {
    throw Object.assign(new Error(code), { code });
  });
}

describe(isProcessRunning, () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("reads this process as running", () => {
    expect(isProcessRunning(process.pid)).toBe(true);
  });

  it("reads another user's process as running", () => {
    failWith("EPERM");

    expect(isProcessRunning(1)).toBe(true);
  });

  it("reads a process that no longer exists as gone", () => {
    failWith("ESRCH");

    expect(isProcessRunning(1)).toBe(false);
  });

  it("reads an ID that isn't a process ID as gone", () => {
    expect(isProcessRunning(Number.NaN)).toBe(false);
  });
});
