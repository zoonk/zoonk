import { prisma } from "@zoonk/db";
import { expect, test } from "./fixtures";
import { stopRuns } from "./generation-run";

const DRAFT_URL = /\/start\?draft=(?<id>[0-9a-f-]{36})$/u;

test.describe("Home page", () => {
  test("a visitor picks an example, sends it and reaches their plan's first step", async ({
    page,
  }) => {
    await stopRuns({ page });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: "What's your goal?" })).toBeVisible();

    const field = page.getByRole("textbox", { name: "I want to" });
    await expect(field).toHaveValue("");

    await page.getByRole("link", { name: "I want to understand quantum physics" }).click();
    await expect(field).toHaveValue("understand quantum physics");
    await expect(page).toHaveURL(/\/$/u);

    await page.getByRole("button", { name: "Build my plan" }).click();
    await expect(page).toHaveURL(DRAFT_URL);

    const id = DRAFT_URL.exec(page.url())?.groups?.id ?? "";

    await expect(
      prisma.onboardingDraft.findUniqueOrThrow({ select: { prompt: true }, where: { id } }),
    ).resolves.toStrictEqual({ prompt: "understand quantum physics" });
  });
});

test.describe("Solutions and features", () => {
  test("a solution page leads to the feature it names, and each answers its own questions", async ({
    page,
  }) => {
    await page.goto("/solutions/exam-prep");

    await expect(
      page.getByRole("heading", { level: 1, name: /Exam prep, one planned day at a time\./u }),
    ).toBeVisible();

    await expect(page.getByText("Which exams can I study for?")).toBeVisible();
    await expect(page.getByText(/^Any exam, such as /u)).toBeVisible();

    await page.getByRole("link", { name: "How mock exams work" }).click();

    await expect(page).toHaveURL(/\/features\/mock-exams$/u);

    await expect(
      page.getByRole("heading", { level: 1, name: /Mock exams timed like the real one\./u }),
    ).toBeVisible();

    await expect(page.getByRole("textbox", { name: "I want to" }).first()).toBeVisible();
  });

  test("an unknown page answers not found", async ({ page }) => {
    const response = await page.goto("/features/not-a-feature");

    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "We couldn't find this page" })).toBeVisible();
  });

  test("the header's menus open and close from the keyboard", async ({ page }) => {
    await page.goto("/features");

    const solutions = page.getByRole("button", { exact: true, name: "Solutions" });
    const menu = page.locator("#solutions-menu");
    const examPrep = menu.getByRole("link", { name: /^Exam prep/u });

    await solutions.focus();
    await page.keyboard.press("Enter");
    await expect(examPrep).toBeVisible();

    await page.keyboard.press("Tab");
    await expect(examPrep).toBeFocused();

    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
    await expect(solutions).toBeFocused();

    const features = page.getByRole("button", { exact: true, name: "Features" });
    await features.focus();
    await page.keyboard.press("Enter");

    const mistakeReview = page
      .locator("#features-menu")
      .getByRole("link", { name: /^Mistake review/u });

    await mistakeReview.click();

    await expect(page).toHaveURL(/\/features\/mistake-review$/u);
  });
});
