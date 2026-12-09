import { ensureGuest } from "@zoonk/e2e/fixtures/guests";
import { mockCentralAuthTransport } from "./auth-transport";
import { expect, test } from "./fixtures";

test("a guest can create an account after leaving and returning to the app", async ({ page }) => {
  await ensureGuest(page);
  await mockCentralAuthTransport(page);
  await page.goto("/today");

  const trigger = page.getByRole("button", { name: /Guest.*User menu/iu });
  await trigger.click();

  await expect(page.getByRole("menuitem", { name: "Create a free account" })).toBeVisible();
  await expect(page.getByRole("menuitem", { exact: true, name: "Log in" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Log out" })).toHaveCount(0);

  await page.getByRole("menuitem", { exact: true, name: "Pricing" }).click();

  await expect(page).toHaveURL(/\/pricing$/u);

  await expect(
    page.getByRole("heading", {
      level: 1,
      name: "Follow your study plan all the way to your exam, your move abroad or your new job.",
    }),
  ).toBeVisible();

  await page.goBack();

  await expect(page).toHaveURL(/\/today$/u);

  await trigger.click();
  await page.getByRole("menuitem", { name: "Create a free account" }).click();

  await expect(page.getByLabel("Email")).toBeVisible();
});

test("a guest can open translated feedback from the public shell", async ({ page }) => {
  const missing: string[] = [];

  page.on("console", (message) => {
    if (message.text().includes("MISSING_MESSAGE")) {
      missing.push(message.text());
    }
  });

  await ensureGuest(page);
  await page.addInitScript(() => sessionStorage.setItem("zoonk:account-deleted", "1"));
  await page.goto("/pt/pricing");

  await expect(page.getByText("Sua conta foi excluída.")).toBeVisible();

  await page.getByRole("button", { name: /Menu do usuário/u }).click();
  await page.getByRole("menuitem", { name: "Busque ou pergunte…" }).click();

  const palette = page.getByRole("dialog", { name: "Buscar ou perguntar" });
  await palette.getByRole("combobox").fill("Enviar feedback");
  await palette.getByRole("option", { name: /^Enviar feedback/u }).click();

  const feedback = page.getByRole("dialog", { name: "Enviar feedback" });

  await expect(feedback.getByText(/A gente responde por e-mail/u)).toBeVisible();
  expect(missing).toEqual([]);
});
