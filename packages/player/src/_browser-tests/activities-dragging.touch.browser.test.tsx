import { describe, expect, it, vi } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectVerdict,
  openActivity,
  press,
  readTheQuestion,
  sortCard,
  sortedCard,
} from "../_test-utils/activity-player";
import {
  doubleTap,
  holdAndDrag,
  holdFinger,
  liftFinger,
  slideFinger,
  swipeFrom,
  swipeUpFrom,
  tap,
} from "../_test-utils/touch-screen";

const SWIPE_PX = 200;

/** A busy machine can deliver the flick after the hold that starts a drag; paused, the page's hold timer can't run out mid-swipe. */
async function flick(swipe: () => Promise<void>) {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  try {
    await swipe();
    vi.runOnlyPendingTimers();
  } finally {
    vi.useRealTimers();
  }
}

describe("dragging activity items with a finger", () => {
  it.each([
    { name: "Corner C", template: "geometryBoard", value: "0" },
    { name: "Split across the width", template: "areaModel", value: "16" },
  ] as const)(
    "$template: the handle follows the finger to the last step",
    async ({ name, template, value }) => {
      openActivity({ template });
      const handle = page.getByRole("slider", { name });

      await expect.element(handle).toBeInViewport();

      await swipeFrom(handle, { x: -40 });

      await expect.element(handle).toHaveAttribute("aria-valuenow", value);
    },
  );

  it.each(["", "5"])("scrolling from the number line leaves the answer at %j", async (answer) => {
    await page.viewport(375, 520);
    openActivity({ template: "numberLine" });

    const field = page.getByRole("textbox");
    const dot = page.getByRole("slider");

    await expect.element(dot).toBeVisible();

    if (answer) {
      await field.fill(answer);
    }

    const track = dot.element().closest("svg")!.querySelector("rect")!;
    track.scrollIntoView({ behavior: "instant", block: "center" });
    const scroller = page.getByRole("main").element();
    const top = scroller.scrollTop;

    const settled = new Promise((resolve) => {
      scroller.addEventListener("scrollend", resolve, { once: true });
    });

    await swipeUpFrom(page.elementLocator(track), 96);
    await settled;

    expect(scroller.scrollTop).toBeGreaterThan(top);
    await expect.element(field).toHaveValue(answer);

    await page.viewport(375, 812);
  });

  it("unit circle: the angle where the finger lands is the one checked", async () => {
    openActivity({ template: "unitCircle" });
    const point = page.getByRole("slider", { name: "Point on the circle" });

    await expect.element(point).toBeInViewport();

    await swipeFrom(point, { x: -14, y: -51 });

    await expect.element(point).toHaveAttribute("aria-valuenow", "30");

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("labeled diagram: a name held and dragged onto a spot labels it", async () => {
    openActivity({ template: "labeledDiagram" });

    await holdAndDrag({
      from: page.getByRole("button", { name: "Put Right ventricle on spot 1" }),
      to: page.getByRole("button", { name: "Spot 3: empty" }),
    });

    await expect
      .element(page.getByRole("button", { name: "Spot 3: Right ventricle" }))
      .toBeVisible();
  });

  it("labeled diagram: a quick swipe over the names scrolls instead of dragging", async () => {
    // A small phone, so the last spot starts below the fold whatever sits over the title.
    await page.viewport(375, 667);
    openActivity({ template: "labeledDiagram" });
    const lastSpot = page.getByRole("button", { name: "Spot 5: empty" });

    await expect.element(lastSpot).toBeVisible();
    await expect.element(lastSpot).not.toBeInViewport();

    const scroller = page.getByRole("main").element();

    // Chrome on Linux drops a tap that stops a coasting scroll, so the next test's first tap would vanish if this one still coasts.
    const settled = new Promise((resolve) => {
      scroller.addEventListener("scrollend", resolve, { once: true });
    });

    await flick(() =>
      swipeUpFrom(page.getByRole("button", { name: "Put Aorta on spot 1" }), SWIPE_PX),
    );

    await expect.element(lastSpot).toBeInViewport();
    await expect.element(page.getByRole("button", { name: "Put Aorta on spot 1" })).toBeVisible();

    await settled;
    await page.viewport(375, 812);
  });

  it("labeled diagram: tapping a name still puts it on the highlighted spot", async () => {
    openActivity({ template: "labeledDiagram" });

    // A busy machine can deliver the tap's end after the hold that starts a drag; paused, the page's hold timer can't run out mid-tap.
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

    try {
      await tap(page.getByRole("button", { name: "Put Aorta on spot 1" }));
    } finally {
      vi.useRealTimers();
    }

    await expect.element(page.getByRole("button", { name: "Spot 1: Aorta" })).toBeVisible();
  });

  it("Punnett grid: a quick second tap on a value that fills the grid picks no share", async () => {
    openActivity({ template: "combinationGrid" });

    for (const value of ["Pp Purple", "pp White", "Pp Purple"]) {
      // oxlint-disable-next-line no-await-in-loop -- The palette fills one square at a time.
      await tap(page.getByRole("button", { exact: true, name: value }));
    }

    await doubleTap(page.getByRole("button", { exact: true, name: "pp White" }));

    await expect.element(page.getByRole("radio").first()).toBeVisible();
    await expect.element(page.getByRole("radio", { checked: true })).not.toBeInTheDocument();

    const share = page.getByRole("radio", { name: /1 in 2/u });
    await readTheQuestion();
    await tap(share);

    await expect.element(share).toBeChecked();

    await tap(page.getByRole("button", { name: /^Square 1,/u }));
    await doubleTap(page.getByRole("button", { exact: true, name: "pp White" }));

    await expect.element(page.getByRole("radio").first()).toBeVisible();
    await expect.element(share).toBeChecked();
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
