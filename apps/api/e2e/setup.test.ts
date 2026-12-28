import { type Page } from "@playwright/test";
import { db, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getOTPForEmail } from "@zoonk/e2e/fixtures/login-codes";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { translatePage } from "@zoonk/e2e/page-translation";
import { cleanupVerifications } from "./helpers/db";
import { clickWithConnectionDown } from "./helpers/server-actions";
import { E2E_MAIN_APP_URL } from "./main-app-url";

const REDIRECT_URL = `${E2E_MAIN_APP_URL}/test`;

async function signInToSetup({
  email,
  page,
  redirectTo = REDIRECT_URL,
}: {
  email: string;
  page: Page;
  redirectTo?: string;
}) {
  await page.goto(`/auth/login?redirectTo=${encodeURIComponent(redirectTo)}`);
  await page.getByLabel(/email/iu).fill(email);
  await page.getByRole("button", { name: /^continue$/iu }).click();
  await page.waitForURL(/\/auth\/en\/otp/u);

  const otp = await getOTPForEmail(email);

  if (!otp) {
    throw new Error("OTP not found in database");
  }

  await page.getByRole("textbox", { name: "Code from the email" }).fill(otp);

  await page.waitForURL(/\/auth\/en\/setup/u);
}

test.describe("Profile Setup Flow", () => {
  test("a name typed and sent before the page loaded is saved with a free username when another learner took the email's one meanwhile", async ({
    page,
  }) => {
    const prefix = `e2eearly${Date.now()}`;
    const email = `${prefix}@zoonk.test`;

    await signInToSetup({ email, page });

    const loadScripts = await holdScripts(page);
    await page.reload({ waitUntil: "domcontentloaded" });

    await db
      .insert(tables.users)
      .values({ email: `other-${email}`, emailVerified: true, name: "Other", username: prefix });

    const handoff = page.waitForRequest((req) => {
      const url = req.url();
      return url.startsWith(REDIRECT_URL) && new URL(url).searchParams.has("token");
    });

    await page.getByRole("textbox", { exact: true, name: "Name" }).fill("Early Learner");
    const submit = page.getByRole("button", { name: /^continue$/iu });

    await expect(submit).toBeEnabled();

    await submit.click();
    await loadScripts();
    await handoff;

    const saved = foundRow(await db.query.users.findFirst({ where: { email } }));

    expect(saved.name).toBe("Early Learner");
    expect(saved.username).toMatch(new RegExp(`^${prefix}_\\d+$`, "u"));

    await cleanupVerifications(email);
  });

  test("revisiting the callback writes nothing; a named account without a username confirms one on the setup, after a dropped connection", async ({
    page,
  }) => {
    const prefix = `e2enamed${Date.now()}`;
    const email = `${prefix}@zoonk.test`;
    const callback = `/auth/callback?redirectTo=${encodeURIComponent(REDIRECT_URL)}`;
    const unnamed = { name: "Named Learner", username: null };

    await db.insert(tables.users).values({ email, emailVerified: true, name: "Named Learner" });

    await signInToSetup({ email, page });

    await expect(
      db.query.users.findFirst({ where: { email } }).then(foundRow),
    ).resolves.toMatchObject(unnamed);

    await page.goto(callback);
    await page.waitForURL(/\/auth\/en\/setup/u);

    await expect(
      db.query.users.findFirst({ where: { email } }).then(foundRow),
    ).resolves.toMatchObject(unnamed);

    const name = page.getByRole("textbox", { exact: true, name: "Name" });
    const submit = page.getByRole("button", { name: /^continue$/iu });

    await expect(name).toHaveValue("Named Learner");

    await clickWithConnectionDown(submit);

    await expect(page.getByText("We couldn’t save your profile. Try again.")).toBeVisible();
    await expect(name).toHaveValue("Named Learner");

    const handoff = page.waitForRequest((req) => {
      const url = req.url();
      return url.startsWith(REDIRECT_URL) && new URL(url).searchParams.has("token");
    });

    await submit.click();
    await handoff;

    const saved = foundRow(await db.query.users.findFirst({ where: { email } }));

    expect(saved).toMatchObject({ name: "Named Learner", username: prefix });

    const again = await page.request.get(callback, { maxRedirects: 0 });
    const location = new URL(again.headers().location ?? "", REDIRECT_URL);

    expect(again.status()).toBe(307);
    expect(`${location.origin}${location.pathname}`).toBe(REDIRECT_URL);
    expect(location.searchParams.get("token")).toBeTruthy();

    await expect(
      db.query.users.findFirst({ where: { email } }).then(foundRow),
    ).resolves.toStrictEqual(saved);

    await cleanupVerifications(email);
  });

  test("a username somebody has can't be chosen, and a free one is saved as typed", async ({
    page,
  }) => {
    const prefix = `e2echosen${Date.now()}`;
    const email = `${prefix}@zoonk.test`;
    const taken = `${prefix}_taken`;

    await db
      .insert(tables.users)
      .values({ email: `other-${email}`, emailVerified: true, name: "Other", username: taken });

    await signInToSetup({ email, page });

    const username = page.getByRole("textbox", { name: "Username" });
    const submit = page.getByRole("button", { name: /^continue$/iu });

    await expect(username).toHaveValue(prefix);

    await expectHydrated(username);
    await page.getByRole("textbox", { exact: true, name: "Name" }).fill("Ana Souza");
    await username.fill(taken);

    await expect(page.getByText(`${taken} is already taken`)).toBeVisible();
    await expect(submit).toBeDisabled();

    await username.fill(`${prefix}_ana`);

    await expect(page.getByText(`${prefix.replaceAll("_", "-")}-ana.zoonk.me`)).toBeVisible();

    const handoff = page.waitForRequest((req) => {
      const url = req.url();
      return url.startsWith(REDIRECT_URL) && new URL(url).searchParams.has("token");
    });

    await submit.click();
    await handoff;

    const saved = foundRow(await db.query.users.findFirst({ where: { email } }));

    expect(saved.username).toBe(`${prefix}_ana`);

    await cleanupVerifications(email);
  });

  test("a page the browser translates keeps working when React replaces the translated text", async ({
    page,
  }) => {
    const email = `e2etranslated${Date.now()}@zoonk.test`;

    await signInToSetup({ email, page });
    const name = page.getByRole("textbox", { exact: true, name: "Name" });
    await expectHydrated(name);
    await translatePage(page);

    // The translator splits numbers off, as Chrome's does: "[Use ][150][ characters or fewer.]".
    const tooLong = "[ characters or fewer.]";
    await page.getByRole("textbox", { exact: true, name: "[Name]" }).fill("a".repeat(151));

    await expect(page.getByText(tooLong)).toBeVisible();

    // React removes its own text node, which the translator already swapped for its wrappers.
    await page.getByRole("textbox", { exact: true, name: "[Name]" }).fill("Translated Learner");

    await expect(page.getByText(tooLong)).toBeHidden();

    const handoff = page.waitForRequest((req) => {
      const url = req.url();
      return url.startsWith(REDIRECT_URL) && new URL(url).searchParams.has("token");
    });

    await page.getByRole("button", { name: /^\[continue\]/iu }).click();
    await handoff;

    await cleanupVerifications(email);
  });
});
