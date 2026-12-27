import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import {
  expectVerdict,
  openActivity,
  press,
  sortCard,
  sortedCard,
} from "../_test-utils/activity-player";
import {
  holdAndDrag,
  holdFinger,
  liftFinger,
  slideFinger,
  swipeUpFrom,
  tap,
} from "../_test-utils/touch-screen";

const SWIPE_PX = 200;

/** A busy machine can deliver a gesture's end after the hold that starts a drag; paused, the page's hold timer can't run out mid-gesture. */
async function withPausedTimers(gesture: () => Promise<void>) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  try {
    await gesture();
  } finally {
    vi.useRealTimers();
  }
}

describe("dragging activity items with a finger", () => {
  it("categorize: a quick swipe over a sorted card scrolls instead of dragging", async () => {
    await page.viewport(375, 480);
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "Same substance", item: "Rusting iron" });
    await sortCard({ group: "New substance", item: "Burning wood" });

    const card = sortedCard({ group: "Same substance", item: "Rusting iron" });
    const scroller = page.getByRole("main").element();
    scroller.scrollTo({ behavior: "instant", top: 0 });

    // Chrome on Linux drops a tap that stops a coasting scroll, so the next test's first tap would vanish if this one still coasts.
    const settled = new Promise((resolve) => {
      scroller.addEventListener("scrollend", resolve, { once: true });
    });

    await withPausedTimers(async () => {
      await swipeUpFrom(card, SWIPE_PX);
      vi.runOnlyPendingTimers();
    });

    await settled;

    expect(scroller.scrollTop).toBeGreaterThan(0);
    await expect.element(card).toBeVisible();
  });

  it("categorize: the card held and dragged onto a group sorts it", async () => {
    openActivity({ template: "categorize" });

    await holdAndDrag({
      from: page.getByText("Melting ice", { exact: true }),
      to: page.getByRole("button", { name: "Same substance" }),
    });

    await expect.element(page.getByText("1 of 3 sorted", { exact: true })).toBeVisible();

    await expect
      .element(page.getByRole("button", { name: "Same substance" }).getByText("Melting ice"))
      .toBeVisible();
  });

  it("categorize: holding a Move to choice moves the card instead of lifting its row", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "Same substance", item: "Rusting iron" });
    await sortCard({ group: "New substance", item: "Burning wood" });
    await tap(sortedCard({ group: "Same substance", item: "Rusting iron" }));
    await holdFinger(page.getByRole("menuitem", { name: "New substance" }));
    await liftFinger();

    await expect
      .element(sortedCard({ group: "New substance", item: "Rusting iron" }))
      .toBeVisible();
  });

  it("categorize: a row still held when Check is pressed leaves the checked groups alone", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "Same substance", item: "Rusting iron" });
    await sortCard({ group: "New substance", item: "Burning wood" });

    const finger = await holdFinger(sortedCard({ group: "Same substance", item: "Rusting iron" }));
    await slideFinger(finger, page.getByRole("region", { name: "New substance" }));
    await press("Enter");
    await expectVerdict("Not quite");
    await liftFinger();

    await expect.element(page.getByText("2 of 3 in the right group")).toBeInTheDocument();

    await expect
      .element(page.getByRole("region", { name: "Same substance" }).getByText("Rusting iron"))
      .toBeVisible();
  });
});
