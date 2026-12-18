import { describe, expect, it, vi } from "vitest";
import { type Locator, page } from "vitest/browser";
import {
  checkActivity,
  dragOnto,
  expectVerdict,
  openActivity,
  sortCard,
  sortedCard,
} from "../_test-utils/activity-player";

const MOVE_STEPS = 12;

async function dragWithMouse({ from, to }: { from: Locator; to: Locator }) {
  await expect.element(to).toBeVisible();

  to.element().scrollIntoView({ block: "nearest" });

  await expect.element(from).toBeInViewport();

  // dnd-kit swallows clicks until 50 ms after a drag ends; running its timer lets the next click land, as a person's would.
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });

  try {
    await dragOnto(from, to, { steps: MOVE_STEPS });
    vi.runOnlyPendingTimers();
  } finally {
    vi.useRealTimers();
  }
}

describe("dragging activity items with a mouse", () => {
  it("categorize: a sorted card dragged onto another group moves there", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "Same substance", item: "Rusting iron" });
    await sortCard({ group: "New substance", item: "Burning wood" });

    await dragWithMouse({
      from: sortedCard({ group: "Same substance", item: "Rusting iron" }),
      to: page.getByRole("region", { name: "New substance" }),
    });

    await expect
      .element(sortedCard({ group: "New substance", item: "Rusting iron" }))
      .toBeVisible();

    await expect.element(page.getByRole("menu")).not.toBeInTheDocument();

    await checkActivity();
    await expectVerdict("Correct!");
  });
});
