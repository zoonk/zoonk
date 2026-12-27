import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import {
  checkActivity,
  expectVerdict,
  focusOn,
  openActivity,
  press,
  readTheQuestion,
  valueInput,
} from "../_test-utils/activity-player";

const HEART_SPOTS = ["Right atrium", "Left atrium", "Right ventricle", "Left ventricle", "Aorta"];

const PHOTOSYNTHESIS = [
  "Chlorophyll absorbs sunlight",
  "Water is split, releasing oxygen",
  "Light energy is stored in ATP and NADPH",
  "The Calvin cycle builds sugar from CO₂",
  "The plant stores sugar as starch",
];

function cellOption(value: string) {
  const isGenotype = /^[A-Za-z]+$/u.test(value);

  return page
    .getByRole("group", { name: "What goes in the highlighted square?" })
    .getByRole("button", { name: new RegExp(isGenotype ? `^${value}` : `^${value}$`, "u") });
}

async function fillSquare(values: readonly string[]) {
  for (const value of values) {
    // oxlint-disable-next-line no-await-in-loop -- The palette fills one square at a time.
    await cellOption(value).click();
  }
}

function waitingStep(text: string) {
  return page.getByRole("button", { name: text });
}

async function buildCarbonDioxide({ doubleBonds }: { doubleBonds: boolean }) {
  await page.getByRole("button", { name: "Add Carbon" }).click();
  await page.getByRole("button", { name: "Add Oxygen bonded to Carbon 1" }).click();
  await page.getByRole("button", { name: "Add Oxygen bonded to Carbon 1" }).click();

  if (doubleBonds) {
    await page.getByRole("button", { name: "Oxygen 1: 1 of 2 bonds" }).click();
    await page.getByRole("button", { name: "Oxygen 2: 1 of 2 bonds" }).click();
  }
}

describe("science activities", () => {
  it("process order: a step too early says what comes first, and the keyboard finishes it", async () => {
    openActivity({ template: "processOrder" });
    await focusOn(waitingStep("The Calvin cycle builds sugar from CO₂"));
    await press("Enter");

    await expect.element(page.getByText("Something comes first")).toBeVisible();

    await expect
      .element(page.getByText("The Calvin cycle runs on the ATP and NADPH that light made."))
      .toBeVisible();

    // The last step has nothing left to choose, so it takes its place by itself.
    for (const step of PHOTOSYNTHESIS.slice(0, -1)) {
      // oxlint-disable-next-line no-await-in-loop -- Each step is there to tap once the one before it is placed.
      await focusOn(waitingStep(step));
      // oxlint-disable-next-line no-await-in-loop -- The same.
      await press("Enter");
    }

    await expectVerdict("Correct!");
  });

  it("molecule builder: two double bonds make carbon dioxide", async () => {
    openActivity({ template: "moleculeBuilder" });
    await buildCarbonDioxide({ doubleBonds: true });

    await expect
      .element(page.getByText("Every atom has all its bonds.", { exact: true }))
      .toBeVisible();

    await checkActivity();
    await expectVerdict("Correct!");
  });

  it("Punnett grid: filling the square answers the share of white flowers", async () => {
    openActivity({ template: "combinationGrid" });
    await fillSquare(["Pp", "Pp", "pp", "pp"]);

    await expect.element(page.getByText("Purple: 2 of 4 · White: 2 of 4")).toBeInTheDocument();

    await readTheQuestion();
    await page.getByRole("radio", { name: /1 in 2/u }).click();
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("Squares showing White: 2 of 4")).toBeInTheDocument();
  });

  it("Punnett grid: two quick clicks on one value fill two squares", async () => {
    openActivity({ template: "combinationGrid" });
    await fillSquare(["Pp"]);
    await cellOption("pp").dblClick();

    await expect
      .element(page.getByRole("button", { name: /^Square 3,.*: empty$/u }))
      .not.toBeInTheDocument();

    await expect.element(page.getByRole("button", { name: /^Square 4,.*: empty$/u })).toBeVisible();
  });

  it("Punnett grid: number keys fill a square picked to change, not the share question", async () => {
    openActivity({ template: "combinationGrid" });
    await fillSquare(["Pp", "Pp", "pp", "pp"]);

    await expect
      .element(page.getByText("What share of the seeds grow white flowers?"))
      .toBeVisible();

    const square = page.getByRole("button", { name: /^Square 1,/u });
    const before = square.element().textContent;
    await square.click();

    const choiceKeys = [
      ...document.querySelectorAll('[data-slot="player-choice-scene-options"] [data-slot="kbd"]'),
    ];

    expect(choiceKeys.length).toBeGreaterThan(0);
    expect(choiceKeys.map((key) => getComputedStyle(key).visibility)).not.toContain("visible");

    expect(
      page
        .getByRole("radio")
        .elements()
        .map((radio) => radio.getAttribute("aria-keyshortcuts")),
    ).toStrictEqual(
      page
        .getByRole("radio")
        .elements()
        .map(() => null),
    );

    await userEvent.keyboard("1");

    await expect.element(page.getByRole("radio", { checked: true })).not.toBeInTheDocument();
    await expect.poll(() => square.element().textContent).not.toBe(before);
  });

  it("two dice grid: shown filled to read, then the sevens are counted", async () => {
    openActivity({ content: engineModeFixtures.combinationGrid.dice, template: "combinationGrid" });

    await expect
      .element(page.getByRole("group", { name: /goes in the highlighted square/u }))
      .not.toBeInTheDocument();

    await valueInput().fill("0.1667");
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("Squares showing 7: 6 of 36")).toBeInTheDocument();
  });
});

describe("science activities with a keyboard only", () => {
  it("labeled diagram works with the keyboard alone", async () => {
    openActivity({ template: "labeledDiagram" });

    for (const [index, name] of HEART_SPOTS.entries()) {
      // oxlint-disable-next-line no-await-in-loop -- Names are placed one after another.
      await focusOn(page.getByRole("button", { name: `Put ${name} on spot ${index + 1}` }));
      // oxlint-disable-next-line no-await-in-loop -- Enter places the focused name, not the answer.
      await press("Enter");

      // oxlint-disable-next-line no-await-in-loop -- The spot shows the name before the next one.
      await expect
        .element(page.getByRole("button", { name: `Spot ${index + 1}: ${name}` }))
        .toBeVisible();
    }

    await focusOn(page.getByRole("button", { name: "Check" }));
    await press("Enter");
    await expectVerdict("Correct!");
  });
});
