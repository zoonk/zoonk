import { randomUUID } from "node:crypto";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getOTPForEmail } from "@zoonk/e2e/fixtures/login-codes";
import { holdScripts } from "@zoonk/e2e/hydration";
import { addAuthenticator, skipPasskey } from "@zoonk/e2e/passkeys";
import { MAIN_URL } from "@zoonk/utils/url";
import { cleanupVerifications } from "./helpers/db";
import { clickWithConnectionDown } from "./helpers/server-actions";

test.describe("Login Page", () => {
  test("signing in directly on the API ends in the main app, after a mistyped email, a dropped connection, and a reload with another email in a second tab", async ({
    context,
    page,
  }) => {
    const email = `e2e-direct-login-${randomUUID()}@zoonk.test`;
    const otherEmail = `e2e-other-tab-${randomUUID()}@zoonk.test`;
    const emailField = page.getByLabel(/email/iu);
    const sendCode = page.getByRole("button", { name: /^continue$/iu });

    await addAuthenticator(page);
    const loadScripts = await holdScripts(page);
    await page.goto("/auth/login", { waitUntil: "domcontentloaded" });
    await emailField.fill("a@b");
    await sendCode.click();
    await loadScripts();

    await expect(page.getByText("Enter a valid email address")).toBeVisible();
    await expect(emailField).toHaveValue("a@b");

    await emailField.fill(email);
    await clickWithConnectionDown(sendCode);

    await expect(page.getByText("We couldn’t send a code. Try again.")).toBeVisible();
    await expect(emailField).toHaveValue(email);

    await sendCode.click();
    await page.waitForURL(/\/auth\/en\/otp\?code=[\da-f-]+$/u);

    const otherTab = await context.newPage();
    await otherTab.goto("/auth/login");
    await otherTab.getByLabel(/email/iu).fill(otherEmail);
    await otherTab.getByRole("button", { name: /^continue$/iu }).click();

    await expect(otherTab.getByText(otherEmail)).toBeVisible();

    await page.reload();

    await expect(page.getByText(email)).toBeVisible();

    const otp = await getOTPForEmail(email);
    await page.getByRole("textbox", { name: "Code from the email" }).fill(otp ?? "");

    await page.waitForURL(/\/auth\/en\/setup$/u);
    await page.getByRole("textbox", { exact: true, name: "Name" }).fill("Direct Learner");

    const mainLogin = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/auth/callback" &&
        response.headers().location === `${MAIN_URL}/login`,
    );

    await page.getByRole("button", { name: /^continue$/iu }).click();
    await skipPasskey(page);
    const redirect = await mainLogin;

    expect(redirect.status()).toBe(307);

    const signedIn = await page.request.get("/auth/login", { maxRedirects: 0 });

    expect(signedIn.status()).toBe(307);
    expect(signedIn.headers().location).toBe("/auth/callback");

    const again = await page.request.get("/auth/callback", { maxRedirects: 0 });

    expect(again.status()).toBe(307);
    expect(again.headers().location).toBe(`${MAIN_URL}/login`);

    await Promise.all([cleanupVerifications(email), cleanupVerifications(otherEmail)]);
  });

  test("a social login that can't reach us says so and can be pressed again", async ({ page }) => {
    const socialUrl = "**/sign-in/social";
    const google = page.getByRole("button", { name: "Continue with Google" });

    await page.route(socialUrl, (route) => route.abort("internetdisconnected"));
    await page.goto("/auth/login");
    await google.click();

    const notifications = page.getByRole("region", { name: "Notifications" });

    await expect(notifications.getByText(/We couldn’t log you in/u)).toBeVisible();

    const retry = page.waitForRequest(socialUrl);
    await google.click();
    await retry;
  });
});
