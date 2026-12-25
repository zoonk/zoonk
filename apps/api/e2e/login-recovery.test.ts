import { db, eq, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { createAuthenticatedApiContext } from "./helpers/auth";

test("central login keeps its form on an error and rejects a revoked cached session", async ({
  browser,
  baseURL,
}) => {
  if (!baseURL) {
    throw new Error("The API E2E server must provide its base URL");
  }

  const { apiContext, user } = await createAuthenticatedApiContext({
    baseURL,
    prefix: "login-recovery",
  });

  await apiContext.get("/v1/auth/get-session");

  const context = await browser.newContext({
    baseURL,
    storageState: await apiContext.storageState(),
  });

  const page = await context.newPage();

  try {
    await page.goto("/auth/login?error=expired");

    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page.getByText("Logging in took too long. Try again.")).toBeVisible();

    // After a failure on our side they're still logged in, so trying again asks for no other code.
    await page.goto("/auth/login?error=failed");
    const goesOn = page.waitForRequest(/\/auth\/callback/u);
    await page.getByRole("link", { name: "Try again" }).click();
    await goesOn;

    await db.delete(tables.sessions).where(eq(tables.sessions.userId, user.id));
    await page.goto("/auth/login");

    await expect(page.getByLabel("Email")).toBeVisible();
    await expect(page).toHaveURL(/\/auth\/en\/login$/u);
  } finally {
    await context.close();
    await apiContext.dispose();
  }
});
