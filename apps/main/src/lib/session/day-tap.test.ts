import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type DayOpenOutcome, openStudyDayAction } from "./day-open-action";
import { sendDayOpen, toTapResult } from "./day-tap";

vi.mock("./day-open-action", () => ({ openStudyDayAction: vi.fn() }));

const INPUT = {
  goalId: "8f5c7f31-35c4-4c35-b31c-2f2ae45d6e3a",
  shownDate: "2026-10-15",
  timeZone: "UTC",
};

const OPENED: DayOpenOutcome = {
  destination: { blockId: "block", kind: "session", sessionId: "session" },
  sessionId: "session",
  status: "opened",
  targetStatus: "next",
};

const RETRYABLE: DayOpenOutcome = { status: "retryable" };

describe(sendDayOpen, () => {
  beforeEach(() => {
    vi.mocked(openStudyDayAction).mockReset();
    vi.stubGlobal("location", new URL("https://zoonk.test/en/today"));
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends once more, in a request of its own, after losing a race", async () => {
    vi.mocked(openStudyDayAction).mockResolvedValueOnce(RETRYABLE).mockResolvedValueOnce(OPENED);

    await expect(sendDayOpen({ input: INPUT, stillHere: async () => true })).resolves.toBe(OPENED);
    expect(openStudyDayAction).toHaveBeenCalledTimes(2);
    expect(openStudyDayAction).toHaveBeenNthCalledWith(2, INPUT);
  });

  it("never sends a third time: a second loss is the tap's failure", async () => {
    vi.mocked(openStudyDayAction).mockResolvedValue(RETRYABLE);

    const outcome = await sendDayOpen({ input: INPUT, stillHere: async () => true });

    expect(openStudyDayAction).toHaveBeenCalledTimes(2);
    expect(toTapResult(outcome)).toStrictEqual({ kind: "failed" });
  });

  it("doesn't try again once the learner left the screen the tap was made on", async () => {
    vi.mocked(openStudyDayAction).mockResolvedValue(RETRYABLE);

    await sendDayOpen({ input: INPUT, stillHere: async () => false });

    expect(openStudyDayAction).toHaveBeenCalledOnce();
  });
});
