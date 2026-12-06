import { activityContentFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { act } from "react";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectCount,
  expectMathVisible,
  expectSideBySide,
  expectVerdict,
  focusOn,
  openActivity,
  openExplain,
  press,
  pressOnPage,
  sortCard,
  sortedCard,
} from "../_test-utils/activity-player";
import { atViewport } from "../_test-utils/browser-viewport";
import { onDevice } from "../_test-utils/device-media";
import { renderLessonPlayer } from "../_test-utils/render-lesson-player";
import { buildLesson } from "../preview/preview-lesson";
import { activityStep } from "../preview/preview-steps";

const NUMBERED_BEAKERS = {
  alt: "Two beakers side by side, numbered 1 and 2",
  parts: ["left beaker", "right beaker"],
  prompt: "Two beakers on a lab bench",
};

async function expectHeard(text: string) {
  await expect.element(page.getByText(text, { exact: true })).toBeInTheDocument();
}

async function matchCards(left: string, right: string) {
  await page.getByRole("button", { exact: true, name: left }).click();
  await page.getByRole("button", { exact: true, name: right }).click();
}

const sortedStatus = () =>
  page.getByRole("paragraph").filter({ hasText: "All sorted. Choose a card to move it." });

describe("reasoning activities", () => {
  it("categorize: a long sorted card keeps the groups under the learner's thumb", async () => {
    await atViewport({ height: 844, width: 390 }, async () => {
      const fixture = activityContentFixtures.categorize;

      const text =
        "Melting ice in a bowl on a warm kitchen counter changes the shape of the water without making a new substance";

      openActivity({
        content: {
          ...fixture,
          fields: {
            ...fixture.fields,
            groups: fixture.fields.groups.toReversed(),
            items: fixture.fields.items.map((item) =>
              item.id === "i2" ? { ...item, text } : item,
            ),
          },
        },
        template: "categorize",
      });

      const group = page.getByRole("button", { name: "Same substance" });

      await expect.element(group).toBeVisible();

      const height = group.element().getBoundingClientRect().height;
      const nextGroup = page.getByRole("button", { name: "New substance" });
      const nextTop = nextGroup.element().getBoundingClientRect().top;

      await sortCard({ group: "Same substance", item: text });

      expect(group.element().getBoundingClientRect().height).toBe(height);
      expect(nextGroup.element().getBoundingClientRect().top).toBe(nextTop);
    });
  });

  it("categorize: a card name that fits stays readable beside the count", async () => {
    await atViewport({ height: 844, width: 390 }, async () => {
      const fixture = activityContentFixtures.categorize;
      const text = "Warming a metal spoon in hot tea";

      openActivity({
        content: {
          ...fixture,
          fields: {
            ...fixture.fields,
            items: fixture.fields.items.map((item) =>
              item.id === "i3"
                ? { ...item, groupId: "physical", text, why: "It is still metal." }
                : item,
            ),
          },
        },
        template: "categorize",
      });

      await sortCard({ group: "Same substance", item: "Melting ice" });
      await sortCard({ group: "Same substance", item: text });

      const group = page.getByRole("button", { name: "Same substance" });

      await expect.element(group.getByText("+1", { exact: true })).toBeVisible();

      const preview = group.element().querySelector('[data-slot="categorize-preview"]');
      const chip = preview?.firstElementChild;

      if (!chip) {
        throw new Error("The sorted group must show its latest card.");
      }

      expect(chip.scrollWidth).toBeLessThanOrEqual(chip.clientWidth);
    });
  });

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

  it("categorize: sorting shows no data, so it never says its numbers are examples", async () => {
    openActivity({
      content: { ...activityContentFixtures.categorize, data: { isExample: true } },
      template: "categorize",
    });

    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Example numbers, not real data")).not.toBeInTheDocument();
  });

  it("categorize: a tap on a card already in a group sorts the next card into it", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    const sameSubstance = page.getByRole("button", { name: "Same substance" });

    await sameSubstance.getByText("Melting ice").click();

    await expect.element(page.getByText("2 of 3 sorted", { exact: true })).toBeVisible();
    await expect.element(sameSubstance.getByText("Rusting iron", { exact: true })).toBeVisible();
    await expect.element(sameSubstance.getByText("+1", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Burning wood", { exact: true })).toBeVisible();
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

  it("categorize: a misplaced item says where it belongs and why", async () => {
    await atViewport({ height: 844, width: 390 }, async () => {
      const fixture = activityContentFixtures.categorize;
      const longGroup = "New substance made through a chemical reaction";

      openActivity({
        content: {
          ...fixture,
          fields: {
            ...fixture.fields,
            groups: fixture.fields.groups.map((group) =>
              group.id === "chemical" ? { ...group, label: longGroup } : group,
            ),
          },
        },
        template: "categorize",
      });

      await sortCard({ group: "Same substance", item: "Melting ice" });
      await sortCard({ group: longGroup, item: "Rusting iron" });
      await sortCard({ group: "Same substance", item: "Burning wood" });

      const board = page.getByRole("figure");
      const cards = board.getByRole("listitem");

      const rows = () => {
        const boardTop = board.element().getBoundingClientRect().top;

        return cards
          .elements()
          .map((row) => row.getBoundingClientRect())
          .map(({ height, top }) => ({ height, top: top - boardTop }));
      };

      const before = rows();

      const reserves = cards
        .elements()
        .map((row) =>
          row.querySelector('[data-slot="categorize-correction"]')?.getBoundingClientRect(),
        );

      expect(reserves).toHaveLength(3);
      expect(reserves[0]?.height).toBeGreaterThan(0);
      expect(new Set(reserves.map((reserve) => reserve?.height)).size).toBe(1);

      await checkActivity();
      await expectVerdict("Not quite");

      const missed = page
        .getByRole("region", { name: "Same substance" })
        .getByRole("listitem")
        .filter({ hasText: "Burning wood" });

      const label = missed.getByText(longGroup, { exact: true });

      await expect.element(label).toBeVisible();

      const lines = document.createRange();
      lines.selectNodeContents(label.element());

      expect(lines.getClientRects()).toHaveLength(2);

      await expect
        .element(missed.getByText(`, belongs in ${longGroup}`, { exact: true }))
        .toBeInTheDocument();

      expect(rows()).toStrictEqual(before);

      await openExplain();
      const explain = page.getByRole("dialog", { name: "Explain" });

      await expect
        .element(explain.getByText(`Burning wood belongs in ${longGroup}.`, { exact: true }))
        .toBeVisible();

      await expect.element(explain.getByText("Ash and gas form.")).toBeVisible();
    });
  });

  it("categorize: math cards and groups are heard in words and drawn as math, never LaTeX", async () => {
    await act(async () => {
      openActivity({
        content: {
          ...activityContentFixtures.categorize,
          fields: {
            groups: [
              { id: "half", label: String.raw`Equals $\frac{1}{2}$`, rule: "Half of one." },
              { id: "two", label: "Equals $2$", rule: "Twice one." },
            ],
            items: [
              { groupId: "half", id: "i1", text: String.raw`$\frac{2}{4}$`, why: "Two of four." },
              { groupId: "two", id: "i2", text: String.raw`$\sqrt{4}$`, why: "Two times two." },
              { groupId: "two", id: "i3", text: String.raw`$\frac{4}{2}$`, why: "Four split." },
            ],
          },
          prompt: "Sort each expression by its value.",
        },
        template: "categorize",
      });
    });

    await expectHeard("Sort 3 cards into Equals 1 over 2, Equals 2, one at a time.");

    await pressOnPage("1");
    await expectHeard("square root of 4 is in Equals 1 over 2. Next: 4 over 2.");
    await page.getByRole("button", { name: "Undo" }).click();
    await expectHeard("Took back square root of 4.");
    await pressOnPage("1");
    await pressOnPage("2");
    await pressOnPage("2");
    await expectHeard("2 over 4 is in Equals 2.");
    const firstGroup = page.getByRole("region", { name: /^Equals/u }).first();
    await firstGroup.getByRole("button").click();
    await page.getByRole("menuitem").click();
    await expectHeard("square root of 4 is in Equals 2.");
    await checkActivity();
    await expectVerdict("Not quite");

    const explain = await openExplain();
    const reason = explain.getByRole("listitem").filter({ hasText: /belongs in/u });

    const formulas = reason.getByRole("math");

    await expectCount(formulas, 2);
    await expectMathVisible(formulas.first());
    await expectMathVisible(formulas.last());

    await expect.element(reason).not.toMatchTextContent("$");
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

  it("match pairs: puts each card beside its match once every pair is matched", async () => {
    openActivity({ template: "matchPairs" });
    const pairs = activityContentFixtures.matchPairs.fields.pairs;

    for (const { left, right } of pairs) {
      // oxlint-disable-next-line no-await-in-loop -- A pair is matched by tapping its sides in turn.
      await matchCards(left, right);
    }

    await Promise.all(
      pairs.map(({ left, right }) =>
        expectSideBySide(
          page.getByRole("button", { name: `${left}, matched` }),
          page.getByRole("button", { name: `${right}, matched` }),
        ),
      ),
    );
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

  it("match pairs: shows a card's own why after a wrong try, in sight under a tall board, and no note without one", async () => {
    const why = "Librería is a false friend: a library is a biblioteca.";

    await onDevice({ reducedMotion: "reduce" }, () =>
      atViewport({ height: 520, width: 390 }, async () => {
        openActivity({
          content: {
            ...activityContentFixtures.matchPairs,
            fields: {
              pairs: [
                { id: "a", left: "embarazada", right: "pregnant" },
                { id: "b", left: "éxito", right: "success" },
                { id: "c", left: "librería", right: "bookstore", why },
                { id: "d", left: "constipado", right: "having a cold" },
                { id: "e", left: "carpeta", right: "folder" },
              ],
            },
          },
          template: "matchPairs",
        });

        await matchCards("embarazada", "success");

        await expect.element(page.getByText(/Not quite/u)).not.toBeInTheDocument();

        await page.getByRole("button", { exact: true, name: "pregnant" }).click();
        await matchCards("librería", "folder");
        const note = page.getByText(why, { exact: true });

        await expect.element(note).toBeInTheDocument();

        await expect
          .poll(() => {
            const box = note.element().getBoundingClientRect();
            const bar = document.querySelector("[data-slot=bottom-bar]")?.getBoundingClientRect();
            return box.bottom <= (bar?.top ?? window.innerHeight);
          })
          .toBe(true);
      }),
    );
  });

  it("match pairs: a screen reader hears math cards in words, not LaTeX", async () => {
    openActivity({
      content: {
        ...activityContentFixtures.matchPairs,
        fields: {
          pairs: [
            {
              id: "half",
              left: String.raw`$\frac{1}{2}$`,
              right: "0.5",
              why: String.raw`$\frac{1}{2}$ is one divided by two.`,
            },
            { id: "square", left: "$3^2$", right: "9" },
          ],
        },
        prompt: "Match each expression to its value.",
      },
      template: "matchPairs",
    });

    await matchCards("1 over 2", "9");

    await expect
      .element(
        page.getByText("1 over 2 and 9 don't go together. 1 over 2 is one divided by two.", {
          exact: true,
        }),
      )
      .toBeInTheDocument();

    await page.getByRole("button", { exact: true, name: "0.5" }).click();

    await expect
      .element(page.getByText("Matched 1 over 2 with 0.5. Pairs matched: 1 of 2.", { exact: true }))
      .toBeInTheDocument();

    await expect.element(page.getByRole("button", { name: "1 over 2, matched" })).toBeDisabled();
    await expect.element(page.getByRole("button", { name: "3 squared" })).toBeEnabled();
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

  it("argument builder: a weak quote names the stronger one", async () => {
    openActivity({ template: "argumentBuilder" });
    await page.getByRole("button", { name: /Use as evidence: O brawling love/u }).click();
    await page.getByRole("button", { name: "Take the quote out" }).click();
    await page.getByRole("button", { name: /Use as evidence: O brawling love/u }).click();
    await page.getByRole("button", { name: /Use as reasoning: Juliet herself/u }).click();
    await checkActivity();
    await expectVerdict("Not quite");
    const explain = await openExplain();

    await expect.element(explain.getByText("Stronger evidence")).toBeVisible();
    await expect.element(explain.getByText("It is about Rosaline.")).toBeVisible();
  });

  it("find the error: tapping the wrong step shows its fix", async () => {
    openActivity({ template: "findError" });
    await page.getByRole("radio", { name: /Step 2: Down 20%/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
    const explain = await openExplain();

    await expect.element(explain.getByText("120 × 0.8 = 96, not 100.")).toBeVisible();
  });

  it("find the error: another step points to the wrong one", async () => {
    openActivity({ template: "findError" });
    await page.getByRole("radio", { name: /Step 3: So the price/u }).click();
    await checkActivity();
    await expectVerdict("Not quite");
    const explain = await openExplain();

    await expect.element(explain.getByText("The wrong step is step 2.")).toBeVisible();
  });

  it("spot the AI's mistake: the answer is labeled as an AI assistant's", async () => {
    const fixture = activityContentFixtures.findError;
    const content = { ...fixture, fields: { ...fixture.fields, author: "ai" } };

    openActivity({ content, template: "findError" });

    await expect.element(page.getByText("Someone asked an AI assistant")).toBeVisible();

    await expect
      .element(page.getByRole("list", { name: "The AI assistant's answer" }))
      .toBeVisible();

    await page.getByRole("radio", { name: /Step 2: Down 20%/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("spot the AI's mistake: the problem's data reads as a table, not a line of pipes", async () => {
    const fixture = activityContentFixtures.findError;

    const problem = [
      "Sabrina asked the AI: how many distinct requests are in this log?",
      "",
      "| request | event | action |",
      "|---|---|---|",
      "| 801 | E11 | opened |",
      "| 801 | E12 | assigned |",
      "| 802 | E13 | opened |",
    ].join("\n");

    openActivity({
      content: { ...fixture, fields: { ...fixture.fields, author: "ai", problem } },
      template: "findError",
    });

    const table = page.getByRole("table");

    await expect.element(table.getByRole("columnheader", { name: "request" })).toBeVisible();
    await expect.element(table.getByRole("cell", { name: "E12" })).toBeVisible();
    await expect.element(page.getByText("how many distinct requests")).toBeVisible();
    await expect.element(page.getByText("|---|", { exact: false })).not.toBeInTheDocument();
  });
});

describe("reasoning activities with only a keyboard", () => {
  it("categorize: number keys sort nothing while its numbered picture is drawn", async () => {
    const step = activityStep({
      content: { ...activityContentFixtures.categorize, image: NUMBERED_BEAKERS },
      image: null,
      imagePending: true,
    });

    renderLessonPlayer({ lesson: buildLesson([step]) });

    await expect.element(page.getByText("Drawing the picture…")).toBeVisible();
    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();

    await pressOnPage("1");

    await expect.element(page.getByText("1 of 3 sorted", { exact: true })).not.toBeInTheDocument();
    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();
  });

  it("categorize: sorting the last card while Undo has focus moves focus to the status", async () => {
    openActivity({ template: "categorize" });
    await sortCard({ group: "Same substance", item: "Melting ice" });
    await sortCard({ group: "New substance", item: "Rusting iron" });
    await focusOn(page.getByRole("button", { name: "Undo" }));
    await press("Enter");

    await expect.element(page.getByRole("button", { name: "Undo" })).toHaveFocus();

    await press("1");
    await press("1");

    await expect.element(sortedStatus()).toHaveFocus();
  });

  it("categorize: number keys sort each card in turn, then Enter checks", async () => {
    openActivity({ template: "categorize" });
    await focusOn(page.getByRole("button", { name: "New substance" }));
    await press("2");
    await press("1");
    await press("1");

    await expect.element(sortedStatus()).toHaveFocus();

    await press("Enter");
    await expectVerdict("Correct!");
  });

  it("categorize: Escape closes a card's menu and stays on the activity", async () => {
    const { onExit } = openActivity({ template: "categorize" });

    await expect.element(page.getByText("0 of 3 sorted", { exact: true })).toBeVisible();

    await pressOnPage("2");
    await press("1");
    await press("1");
    await focusOn(sortedCard({ group: "Same substance", item: "Melting ice" }));
    await press("Enter");

    const moveToNew = page.getByRole("menuitem", { name: "New substance" });

    await expect.element(moveToNew).toBeVisible();

    await press("Escape");

    await expect.element(moveToNew).not.toBeInTheDocument();

    await expect
      .element(sortedCard({ group: "Same substance", item: "Melting ice" }))
      .toBeVisible();

    expect(onExit).not.toHaveBeenCalled();
  });
});
