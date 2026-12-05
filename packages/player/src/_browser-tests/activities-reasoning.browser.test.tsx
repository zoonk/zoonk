import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectVerdict,
  focusOn,
  openActivity,
  openExplain,
  press,
  pressOnPage,
  sortCard,
  sortedCard,
} from "../_test-utils/activity-player";

async function matchCards(left: string, right: string) {
  await page.getByRole("button", { exact: true, name: left }).click();
  await page.getByRole("button", { exact: true, name: right }).click();
}

describe("reasoning activities", () => {
  it("categorize: every item in its group is right", async () => {
    openActivity({ template: "categorize" });

    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();

    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "New substance", item: "Rusting iron" });
    await sortCard({ group: "New substance", item: "Burning wood" });

    await expect.element(page.getByText("All sorted. Choose a card to move it.")).toBeVisible();

    const group = page.getByRole("heading", { name: "Same substance" });
    const board = page.getByRole("figure");

    const groupTop = () =>
      group.element().getBoundingClientRect().top - board.element().getBoundingClientRect().top;

    const top = groupTop();

    await checkActivity();
    await expectVerdict("Correct!");

    expect(Math.abs(groupTop() - top)).toBeLessThanOrEqual(1);
    await expect.element(page.getByText("3 of 3 in the right group")).toBeVisible();
  });

  it("categorize: Undo takes back the last card", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await page.getByRole("button", { name: "Undo" }).click();

    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Melting ice", { exact: true })).toBeVisible();
  });

  it("categorize: a sorted card moves to another group from its menu", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "Same substance", item: "Rusting iron" });
    await sortCard({ group: "New substance", item: "Burning wood" });
    await sortedCard({ group: "Same substance", item: "Rusting iron" }).click();
    await page.getByRole("menuitem", { name: "New substance" }).click();

    await expect
      .element(sortedCard({ group: "New substance", item: "Rusting iron" }))
      .toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("match pairs: matching each pair on the first try is right, checked by the last pair", async () => {
    openActivity({ template: "matchPairs" });
    await matchCards("embarazada", "pregnant");
    await matchCards("éxito", "success");
    await matchCards("librería", "bookstore");

    await expectVerdict("Correct!");
  });

  it("match pairs: each card answers its own number key, the left column first, and a matched card answers none", async () => {
    openActivity({ template: "matchPairs" });
    const libreria = page.getByRole("button", { exact: true, name: "librería" });
    const bookstore = page.getByRole("button", { exact: true, name: "bookstore" });

    await expect.element(libreria).toHaveAttribute("aria-keyshortcuts", "1");
    await expect.element(bookstore).toHaveAttribute("aria-keyshortcuts", "5");

    await press("2");
    await press("6");
    const pregnant = page.getByRole("button", { name: "pregnant, matched" });

    await expect.element(pregnant).toBeDisabled();
    await expect.element(pregnant).not.toHaveAttribute("aria-keyshortcuts");

    await press("1");

    await expect.element(libreria).toHaveAttribute("aria-pressed", "true");

    await press("6");

    await expect.element(libreria).toHaveAttribute("aria-pressed", "true");

    await press("5");

    await expect
      .element(page.getByRole("button", { name: "bookstore, matched with librería" }))
      .toBeDisabled();
  });

  it("match pairs: Escape lets go of a picked card and stays, and leaves once nothing is picked", async () => {
    const { onExit } = openActivity({ template: "matchPairs" });
    const libreria = page.getByRole("button", { exact: true, name: "librería" });

    await expect.element(libreria).toHaveAttribute("aria-keyshortcuts", "1");

    await pressOnPage("1");

    await expect.element(libreria).toHaveAttribute("aria-pressed", "true");

    await press("Escape");

    await expect.element(libreria).toHaveAttribute("aria-pressed", "false");
    expect(onExit).not.toHaveBeenCalled();

    await press("Escape");

    await expect.poll(() => onExit).toHaveBeenCalledOnce();
  });

  it("match pairs: after a wrong pair the first card stays picked, and Explain names the miss beside a board that marks its pair", async () => {
    openActivity({ template: "matchPairs" });
    await matchCards("embarazada", "success");

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeDisabled();
    await expect.element(page.getByRole("button", { name: /^Check/u })).not.toBeInTheDocument();

    await expect
      .element(page.getByRole("button", { exact: true, name: "embarazada" }))
      .toHaveAttribute("aria-pressed", "true");

    await page.getByRole("button", { exact: true, name: "pregnant" }).click();
    await matchCards("éxito", "success");
    await matchCards("librería", "bookstore");
    await expectVerdict("Not quite");
    await page.getByRole("button", { name: "Explain" }).click();

    await expect.element(page.getByText("embarazada → success", { exact: true })).toBeVisible();

    await expect
      .element(page.getByRole("button", { name: "embarazada, matched with pregnant" }))
      .toHaveAttribute("data-state", "missed");

    await expect
      .element(page.getByRole("button", { name: "éxito, matched with success" }))
      .toHaveAttribute("data-state", "right");

    await expect.element(page.getByRole("button", { name: /^Continue/u })).toBeEnabled();
  });

  it("argument builder: the strong quote and reasoning are right", async () => {
    openActivity({ template: "argumentBuilder" });
    await page.getByRole("button", { name: /Use as evidence: It is too rash/u }).click();
    await page.getByRole("button", { name: /Use as reasoning: Juliet herself/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    const explain = await openExplain();

    await expect.element(explain.getByText("It names the speed.")).toBeVisible();
  });

  it("find the error: tapping the wrong step shows its fix", async () => {
    openActivity({ template: "findError" });
    await page.getByRole("radio", { name: /Step 2: Down 20%/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    const explain = await openExplain();

    await expect.element(explain.getByText("120 × 0.8 = 96, not 100.")).toBeVisible();
  });
});

describe("reasoning activities with only a keyboard", () => {
  it("categorize: sorting the last card while Undo has focus moves focus to the status", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "New substance", item: "Rusting iron" });
    await focusOn(page.getByRole("button", { name: "Undo" }));
    await press("Enter");

    await expect.element(page.getByRole("button", { name: "Undo" })).toHaveFocus();

    await press("1");
    await press("1");

    await expect.element(page.getByText("All sorted. Choose a card to move it.")).toHaveFocus();
  });

  it("categorize: number keys sort each card in turn, then Enter checks", async () => {
    openActivity({ template: "categorize" });
    await focusOn(page.getByRole("button", { name: "New substance" }));
    await press("2");
    await press("1");
    await press("1");

    await expect.element(page.getByText("All sorted. Choose a card to move it.")).toHaveFocus();

    await press("Enter");
    await expectVerdict("Correct!");
  });
});
