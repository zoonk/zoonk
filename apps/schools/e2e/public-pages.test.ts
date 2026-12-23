import { expect, test } from "@zoonk/e2e/fixtures";

test("the school's name typed on the home page goes with the visitor, before any script loads", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({ baseURL, javaScriptEnabled: false });
  await page.goto("/pt");
  await page.getByRole("textbox").fill("Escola Jardim das Águas");
  await page.getByRole("textbox").press("Enter");

  await expect(page).toHaveURL(/\/pt\/new\?name=Escola\+Jardim\+das\+%C3%81guas$/u);

  await page.close();
});
