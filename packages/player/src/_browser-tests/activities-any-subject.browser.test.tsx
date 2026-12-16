import { engineModeFixtures } from "@zoonk/testing/fixtures/activity-contents";
import { describe, expect, it } from "vitest";
import { page } from "vitest/browser";
import {
  checkActivity,
  expectMathVisible,
  expectVerdict,
  guessOnScale,
  openActivity,
  openExplain,
  valueInput,
} from "../_test-utils/activity-player";

const cited = engineModeFixtures.guessReveal.cited;

describe("any-subject activities", () => {
  it("guess then reveal: a close guess shows the cited value", async () => {
    openActivity({ content: cited, template: "guessReveal" });

    await expect.element(page.getByText("Move the slider to guess")).toBeVisible();

    await guessOnScale(cited.fields, 14);
    const slider = page.getByRole("slider", { name: "Your guess" });
    const figure = page.getByRole("figure");

    const sliderTop = () =>
      slider.element().getBoundingClientRect().top - figure.element().getBoundingClientRect().top;

    const beforeCheck = sliderTop();
    await checkActivity();
    await expectVerdict("Correct!");

    expect(sliderTop()).toBe(beforeCheck);
    await expect.element(page.getByText("Real value: 14")).toBeVisible();
    await expect.element(page.getByText("Unit: times", { exact: true })).toBeVisible();
    await expect.element(page.getByText("Your guess: 13")).toBeVisible();

    const explain = await openExplain();

    await expect
      .element(explain.getByText(/The usual world map stretches land near the poles/u))
      .toBeVisible();

    await expect.element(explain.getByText("Your guess is close to the real value.")).toBeVisible();
  });

  it("before and after: the change is computed once checked", async () => {
    openActivity({ template: "beforeAfter" });

    await expect.element(page.getByRole("region", { name: "1914" })).not.toBeInTheDocument();

    await page.getByRole("button", { name: "Show after: 1914" }).click();

    await expect
      .element(page.getByRole("region", { name: "1914" }).getByText("1.5", { exact: true }))
      .toBeVisible();

    await valueInput().fill("0.12");
    await checkActivity();
    await expectVerdict("Correct!");

    await expect.element(page.getByText("8.3 times less")).toBeVisible();
  });

  it("activities render lesson math in the prompt and the reveal", async () => {
    openActivity({
      content: {
        ...cited,
        fields: { ...cited.fields, takeaway: String.raw`Africa is about $14 \times$ Greenland.` },
        prompt: "How many Greenlands fit in $A_{Africa}$?",
      },
      template: "guessReveal",
    });

    const prompt = page.getByRole("heading", { name: /How many Greenlands fit in/u });

    await expectMathVisible(prompt.getByRole("math", { includeHidden: true }));

    await expect.element(prompt).not.toMatchTextContent("$");

    await guessOnScale(cited.fields, 14);
    await checkActivity();
    const explain = await openExplain();
    await expectMathVisible(explain.getByRole("math").last());
  });
});
