import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { isChosenToday, setChosenToday } from "./use-today-choice";

describe("today choices with readable storage", () => {
  const KEY = "today-choice-test";
  const stored = new Map<string, string>();

  const storage = {
    getItem: vi.fn((key: string) => stored.get(key) ?? null),
    removeItem: vi.fn((key: string) => stored.delete(key)),
    setItem: vi.fn((key: string, value: string) => stored.set(key, value)),
  };

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 9, 26, 12));
    vi.stubGlobal("localStorage", storage);
    vi.clearAllMocks();
    stored.clear();
    setChosenToday(KEY, false);
  });

  afterEach(() => {
    vi.resetAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it("keeps a choice in this tab when storing it is rejected", () => {
    storage.setItem.mockImplementationOnce(() => {
      throw new Error("Storage write denied");
    });

    setChosenToday(KEY, true);

    expect(storage.getItem(KEY)).toBeNull();
    expect(isChosenToday(KEY)).toBe(true);
  });
});
