import { expect, test } from "@zoonk/e2e/fixtures";
import { openShop } from "./_test-utils/shop";

/** Signed in, these pages skip the proxy, and `next.config.ts` decides their language. */
test("a company's page opens in the language somebody picked, or else their browser's", async ({
  baseURL,
  browser,
}) => {
  const [lead, worker] = await Promise.all([
    browser.newContext({ baseURL, locale: "pt-BR" }),
    browser.newContext({ baseURL, locale: "en-US" }),
  ]);

  const { company } = await openShop({ baseURL, lead, worker });
  const [portuguese, english] = await Promise.all([lead.newPage(), worker.newPage()]);

  await Promise.all([portuguese.goto(`/c/${company}`), english.goto(`/c/${company}`)]);

  await expect(portuguese).toHaveURL(new RegExp(`/pt/c/${company}$`, "u"));
  await expect(portuguese.locator("html")).toHaveAttribute("lang", "pt");
  await expect(english).toHaveURL(new RegExp(`[^/]/c/${company}$`, "u"));
  await expect(english.getByRole("heading", { level: 1, name: "Today" })).toBeVisible();

  await portuguese.goto(`/pt/c/${company}/nothing-here`);

  await expect(portuguese.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();

  await worker.addCookies([{ name: "ZOONK_LOCALE", url: baseURL ?? "", value: "es" }]);
  await english.goto(`/c/${company}/courses?from=mail`);

  await expect(english).toHaveURL(new RegExp(`/es/c/${company}/courses\\?from=mail$`, "u"));

  await Promise.all([lead.close(), worker.close()]);
});
