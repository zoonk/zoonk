import { type Locator, type Page } from "@playwright/test";
import { holdScripts } from "@zoonk/e2e/hydration";
import { type SupportedLocale } from "@zoonk/utils/locale";
import { expect, test } from "./fixtures";

async function selectLanguage({
  expectedPath,
  locale,
  page,
  selector,
}: {
  expectedPath: string;
  locale: SupportedLocale;
  page: Page;
  selector: Locator;
}) {
  await selector.selectOption(locale);

  await expect(page).toHaveURL((url) => url.pathname === expectedPath);
}

test.describe("Language setting in Preferences", () => {
  test("switches the UI to another language and drops the prefix back in English", async ({
    page,
  }) => {
    await page.goto("/settings/appearance");

    await expect(page.getByRole("heading", { level: 1, name: "Preferences" })).toBeAttached();

    const english = page.getByRole("combobox", { name: "App language" });

    await expect(english).toHaveValue("en");

    await selectLanguage({
      expectedPath: "/pt/settings/appearance",
      locale: "pt",
      page,
      selector: english,
    });

    await expect(page.locator("html")).toHaveAttribute("lang", "pt");

    await selectLanguage({
      expectedPath: "/settings/appearance",
      locale: "en",
      page,
      selector: page.getByRole("combobox", { name: "Idioma do app" }),
    });

    await expect(page.getByRole("heading", { level: 1, name: "Preferences" })).toBeAttached();
  });
});

test.describe("Language setting saves the choice", () => {
  test("keeps a language picked before hydration for unprefixed addresses", async ({ page }) => {
    const release = await holdScripts(page);
    await page.goto("/settings/appearance", { waitUntil: "domcontentloaded" });
    await page.getByRole("combobox", { name: "App language" }).selectOption("pt");
    await release();

    await expect(page).toHaveURL(/\/pt\/settings\/appearance$/u);

    await page.goto("/courses");

    await expect(page).toHaveURL(/\/pt\/courses$/u);
  });
});
