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
  await expect(english.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();

  await portuguese.goto(`/pt/c/${company}/nothing-here`);

  await expect(portuguese.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();

  // English comes first here, and Spanish weighs more.
  const weighted = await worker.request.get(`/c/${company}`, {
    headers: { "accept-language": "en;q=0.5,es;q=1" },
    maxRedirects: 0,
  });

  expect(weighted.headers().location).toMatch(new RegExp(`/es/c/${company}$`, "u"));

  await worker.addCookies([{ name: "ZOONK_LOCALE", url: baseURL ?? "", value: "es" }]);
  await english.goto(`/c/${company}/courses/certificates?from=mail`);

  await expect(english).toHaveURL(
    new RegExp(`/es/c/${company}/courses/certificates\\?from=mail$`, "u"),
  );

  // Spanish picked in another tab, and a button pressed on a page still in English.
  const pressedAfterPicking = await worker.request.post(`/c/${company}`, {
    headers: { "next-action": "0".repeat(42) },
    maxRedirects: 0,
  });

  expect(pressedAfterPicking.headers().location).toMatch(new RegExp(`/es/c/${company}$`, "u"));

  // English on a Brazilian phone: its pages, and what a button on one of them sends.
  await lead.addCookies([{ name: "ZOONK_LOCALE", url: baseURL ?? "", value: "en" }]);
  await portuguese.goto(`/c/${company}`);

  await expect(portuguese.getByRole("heading", { level: 1, name: "Home" })).toBeAttached();

  const pressed = await lead.request.post(`/c/${company}`, {
    headers: { "accept-language": "pt-BR,pt;q=0.9", "next-action": "0".repeat(42) },
    maxRedirects: 0,
  });

  expect(pressed.headers().location).toBeUndefined();

  await portuguese.goto("/pricing");

  await expect(portuguese.locator("html")).toHaveAttribute("lang", "en");

  await Promise.all([lead.close(), worker.close()]);
});
