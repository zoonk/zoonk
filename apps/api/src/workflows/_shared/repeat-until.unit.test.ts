import { describe, expect, it, vi } from "vitest";
import { repeatUntil } from "./repeat-until";

function counter(results: number[]) {
  const run = vi.fn(async () => results[run.mock.calls.length - 1] ?? 0);
  return run;
}

describe(repeatUntil, () => {
  it("stops at the first accepted result, waiting only between runs", async () => {
    const run = counter([1, 2, 3, 4]);
    const wait = vi.fn(async () => null);

    await expect(repeatUntil({ done: (value) => value === 3, run, times: 10, wait })).resolves.toBe(
      3,
    );

    expect(run).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it("returns the last result after running the given number of times", async () => {
    const run = counter([1, 2, 3, 4]);
    const wait = vi.fn(async () => null);

    await expect(repeatUntil({ done: () => false, run, times: 3, wait })).resolves.toBe(3);

    expect(run).toHaveBeenCalledTimes(3);
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it("hands each run the result before it", async () => {
    const total = await repeatUntil<number>({
      done: (value) => value >= 10,
      run: async (previous = 0) => previous + 4,
      times: 5,
    });

    expect(total).toBe(12);
  });
});
