import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import { expectVerdict, openActivity } from "../_test-utils/activity-player";

const piano = vi.hoisted(() => ({ ready: Promise.withResolvers(), start: vi.fn() }));

const instrument = vi.hoisted(() => () => ({
  ready: piano.ready.promise,
  start: piano.start,
  stop: vi.fn(),
}));

vi.mock("smplr", () => ({ Soundfont: instrument, SplendidGrandPiano: instrument }));

/** Longer than the chord rings, so a check that didn't wait for it would be here. */
const PAST_THE_CHORD_MS = 2500;

describe("music activities on a slow connection", () => {
  it("keyboard: notes that can't sound yet are judged only once they've been heard", async () => {
    openActivity({
      content: activityContentFixtures.keyboardFretboard,
      template: "keyboardFretboard",
    });

    const keys = page.getByRole("group", { name: "Piano keys" });
    await keys.getByRole("button", { exact: true, name: "C" }).click();
    await page.getByRole("button", { name: "Play it" }).click();

    await new Promise((resolve) => {
      setTimeout(resolve, PAST_THE_CHORD_MS);
    });

    expect(page.getByText("Not quite").query()).toBeNull();

    piano.ready.resolve(null);

    await expect.poll(() => piano.start.mock.calls.length).toBeGreaterThan(0);

    await expectVerdict("Not quite");
  });
});
