import { type Locator, type Page } from "@playwright/test";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { getOTPForEmail } from "@zoonk/e2e/fixtures/login-codes";
import { expectHydrated, holdScripts } from "@zoonk/e2e/hydration";
import { translatePage } from "@zoonk/e2e/page-translation";
import { addAuthenticator, skipPasskey } from "@zoonk/e2e/passkeys";
import { MAIN_URL } from "@zoonk/utils/url";
import { cleanupVerifications } from "./helpers/db";
import { clickWithConnectionDown } from "./helpers/server-actions";

const REDIRECT_URL = `${MAIN_URL}/test`;
const SCHOOLS_REDIRECT_URL = "http://schools.localhost:3999/auth/callback";

/** The app the learner goes back to isn't running, so its request is as far as a test sees. */
function waitForHandoff(page: Page, redirectTo = REDIRECT_URL) {
  return page.waitForRequest((request) => {
    const url = request.url();
    return url.startsWith(redirectTo) && new URL(url).searchParams.has("token");
  });
}

async function signInToSetup({
  email,
  page,
  redirectTo = REDIRECT_URL,
}: {
  email: string;
  page: Page;
  redirectTo?: string;
}) {
  await addAuthenticator(page);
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

/** Sends the form and goes past the passkey offer, back to the app they came from. */
async function finishSetup({
  email,
  page,
  redirectTo,
  submit,
}: {
  email: string;
  page: Page;
  redirectTo?: string;
  submit: Locator;
}) {
  const handoff = waitForHandoff(page, redirectTo);

  await submit.click();
  await skipPasskey(page);
  await handoff;

  return foundRow(await db.query.users.findFirst({ where: { email } }));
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

    const handoff = waitForHandoff(page);

    await page.getByRole("textbox", { exact: true, name: "Name" }).fill("Early Learner");
    const submit = page.getByRole("button", { name: /^continue$/iu });

    await expect(submit).toBeEnabled();

    await submit.click();
    await loadScripts();
    await skipPasskey(page);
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

    const saved = await finishSetup({ email, page, submit });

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

    const saved = await finishSetup({ email, page, submit });

    expect(saved.username).toBe(`${prefix}_ana`);

    await cleanupVerifications(email);
  });

  test("somebody who came from the schools app is asked only their name, and then never again", async ({
    page,
  }) => {
    const email = `e2eschool${Date.now()}@zoonk.test`;
    const redirectTo = `${SCHOOLS_REDIRECT_URL}?next=${encodeURIComponent("/new")}`;

    await signInToSetup({ email, page, redirectTo });
    const name = page.getByRole("textbox", { exact: true, name: "Name" });
    await expectHydrated(name);

    await expect(page.getByRole("textbox", { name: "Username" })).toBeHidden();

    await name.fill("Marta Reis");

    const saved = await finishSetup({
      email,
      page,
      redirectTo: SCHOOLS_REDIRECT_URL,
      submit: page.getByRole("button", { name: /^continue$/iu }),
    });

    expect(saved).toMatchObject({ name: "Marta Reis", username: null });

    const again = await page.request.get(
      `/auth/callback?redirectTo=${encodeURIComponent(redirectTo)}`,
      { maxRedirects: 0 },
    );

    expect(again.headers().location).toMatch(
      /^http:\/\/schools\.localhost:3999\/auth\/callback\?/u,
    );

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

    const handoff = waitForHandoff(page);

    await page.getByRole("button", { name: /^\[continue\]/iu }).click();
    await skipPasskey(page);
    await handoff;

    await cleanupVerifications(email);
  });

  test("a passkey made while signing up logs the learner in from the email field, until it's deleted", async ({
    baseURL,
    context,
    page,
  }) => {
    const email = `e2epasskey${Date.now()}@zoonk.test`;
    // A page that answers, unlike the app's: an error page would interrupt the next one opened.
    const redirectTo = `${baseURL}/robots.txt`;
    const login = `/auth/en/login?redirectTo=${encodeURIComponent(redirectTo)}`;
    const returns = () => page.waitForURL(/\/robots\.txt\?token=/u);
    const lastUsed = page.getByText("Last used").filter({ visible: true });

    await signInToSetup({ email, page, redirectTo });
    await page.getByRole("textbox", { exact: true, name: "Name" }).fill("Passkey Learner");
    await page.getByRole("button", { name: /^continue$/iu }).click();
    await page.getByRole("button", { name: "Create passkey" }).click();
    await returns();

    // This device picks the suggested passkey as soon as the page offers it.
    await context.clearCookies({ name: /session/u });
    await page.goto(login, { waitUntil: "commit" });
    await returns();

    const user = foundRow(await db.query.users.findFirst({ where: { email } }));
    await db.delete(tables.passkeys).where(eq(tables.passkeys.userId, user.id));
    await context.clearCookies({ name: /session/u });

    const offer = Promise.withResolvers<null>();

    await page.route("**/passkey/generate-authenticate-options", async (route) => {
      await offer.promise;
      await route.continue();
    });

    await page.goto(login);

    await expect(lastUsed).toHaveCount(1);

    offer.resolve(null);

    const notifications = page.getByRole("region", { name: "Notifications" });

    await expect(notifications.getByText("That passkey was deleted")).toBeVisible();
    await expect(lastUsed).toHaveCount(0);

    await page.reload();

    await expect(page.getByLabel(/email/iu)).toBeVisible();
    await expect(lastUsed).toHaveCount(0);

    await cleanupVerifications(email);
  });
});
