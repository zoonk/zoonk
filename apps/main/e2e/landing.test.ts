import { instant } from "@next/playwright";
import { prisma } from "@zoonk/db";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { type Page, expect, test } from "./fixtures";
import { waitForStaticPagePrefetch } from "./full-prefetch";
import { stopRuns } from "./generation-run";
import { LONG_NOTES, LONG_NOTES_TITLE, pasteInto } from "./paste";

const DRAFT_URL = /\/start\?draft=(?<id>[0-9a-f-]{36})$/u;

test.describe("Home page", () => {
  test("a visitor picks an example, sends it and reaches their plan's first step", async ({
    page,
  }) => {
    await stopRuns({ page });
    await page.goto("/");

    await expect(page.getByRole("heading", { level: 1, name: "What's your goal?" })).toBeVisible();

    const field = page.getByRole("main").getByRole("textbox", { name: "I want to" });

    await expect(field).toHaveValue("");

    await page
      .getByRole("group", { name: "Examples" })
      .getByRole("link", { name: /become a data analyst/u })
      .click();

    await expect(field).toHaveValue("become a data analyst");
    await expect(page).toHaveURL(/\/$/u);

    await page.getByRole("main").getByRole("button", { name: "Build my plan" }).click();

    await expect(page).toHaveURL(DRAFT_URL);

    const id = DRAFT_URL.exec(page.url())?.groups?.id ?? "";

    await expect(
      prisma.onboardingDraft.findUniqueOrThrow({ select: { prompt: true }, where: { id } }),
    ).resolves.toStrictEqual({ prompt: "become a data analyst" });
  });

  test("a visitor's long paste opens Start with it whole as material, beside their words", async ({
    page,
  }) => {
    await page.goto("/");

    const field = page.getByRole("main").getByRole("textbox", { name: "I want to" });

    await expectHydrated(field);
    await field.fill("pass my bio exam on May 12");
    await pasteInto(field, LONG_NOTES);

    await expect(page).toHaveURL(/\/start$/u);
    await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);
    await expect(field).toHaveValue("pass my bio exam on May 12");
  });

  test("a syllabus pasted before the page's code arrives stays put, then opens Start whole as material, beside the words typed with it", async ({
    page,
  }) => {
    const release = await holdScripts(page);

    await page.goto("/", { waitUntil: "domcontentloaded" });
    const main = page.getByRole("main");
    const field = main.getByRole("textbox", { name: "I want to" });
    await field.fill("pass my bio exam on May 12");
    await pasteInto(field, LONG_NOTES);
    await release();
    await expectHydrated(field);

    await expect(page).toHaveURL(/\/$/u);
    await expect(field).toHaveValue(/^pass my bio exam on May 12/u);

    await main.getByRole("button", { name: "Build my plan" }).click();

    await expect(page).toHaveURL(/\/start$/u);
    await expect(page.getByRole("list", { name: "Your material" })).toContainText(LONG_NOTES_TITLE);

    await expect(page.getByRole("textbox", { name: "I want to" })).toHaveValue(
      "pass my bio exam on May 12",
    );
  });
});

test.describe("Solutions and features", () => {
  test("a feature picked from the Features menu on another feature shows at once", async ({
    page,
  }) => {
    await page.goto("/features/study-plan");
    await pickMockExams(page);

    await expect(page).toHaveURL(/\/features\/mock-exams$/u);
  });
});

/**
 * Opening the menu shows its rows, which starts their prefetch; under `instant()` nothing the server
 * renders at the click arrives, so the page must come whole from that prefetch.
 */
async function pickMockExams(page: Page) {
  const trigger = page.getByRole("button", { exact: true, name: "Features" });
  await expectHydrated(trigger);

  const prefetched = waitForStaticPagePrefetch(page, "/features/mock-exams");
  await trigger.click();
  await prefetched;

  await instant(page, async () => {
    await page
      .locator("#features-menu")
      .getByRole("link", { name: /^Mock exams/u })
      .click();

    await expect(
      page.getByRole("heading", { level: 1, name: "The real exam, before the real exam." }),
    ).toBeVisible();
  });
}
