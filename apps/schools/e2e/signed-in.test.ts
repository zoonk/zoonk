import { expect, test } from "@zoonk/e2e/fixtures";
import { signInAgain, signInNewPerson } from "./account";

test("someone signed in opens the app from the home page, and logging out ends it", async ({
  baseURL,
  context,
  page,
}) => {
  await signInNewPerson({ baseURL, context, name: "Grace Lin" });
  await page.goto("/");

  await expect(page).toHaveURL(/\/today$/u);
  await expect(page.getByRole("heading", { name: "You’re not in a school yet" })).toBeVisible();

  await page.getByRole("button", { name: "Grace Lin" }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();

  await expect(page).not.toHaveURL(/\/today$/u);

  await page.goto("/today");

  await expect(page.getByRole("link", { name: "Log in" })).toBeVisible();
});

test("whoever lost a phone logs out of it from another one", async ({
  baseURL,
  browser,
  context,
  page,
}) => {
  const { email } = await signInNewPerson({ baseURL, context, name: "Grace Lin" });
  const lost = await browser.newContext({ baseURL });
  await signInAgain({ baseURL, context: lost, email });
  const onLost = await lost.newPage();
  await onLost.goto("/today");

  await expect(onLost.getByRole("heading", { name: "You’re not in a school yet" })).toBeVisible();

  await page.goto("/help");
  await page.getByRole("button", { name: "Account options" }).click();
  await page.getByRole("menuitem", { name: "Log out everywhere" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Log out" }).click();

  await expect(page).not.toHaveURL(/\/help$/u);

  await onLost.goto("/classes");

  await expect(onLost.getByRole("link", { name: "Log in" })).toBeVisible();

  await lost.close();
});

test("a visitor can't make an account or a guest here, only come back signed in from Zoonk", async ({
  request,
}) => {
  const attempts = await Promise.all(
    ["sign-up/email", "sign-in/email", "sign-in/anonymous"].map((path) =>
      request.post(`/api/auth/${path}`, { data: {} }),
    ),
  );

  expect(attempts.map((response) => response.status())).toStrictEqual([404, 404, 404]);
});

test("the login page comes back to the page someone was opening", async ({ request }) => {
  const response = await request.get("/login?next=/today", { maxRedirects: 0 });
  const login = new URL(response.headers().location ?? "");
  const callback = new URL(login.searchParams.get("redirectTo") ?? "");

  expect(login.pathname).toBe("/auth/login");
  expect(callback.pathname).toBe("/auth/callback");
  expect(callback.searchParams.get("next")).toBe("/today");
});

test("a phone may read cards and paper with its camera", async ({ request }) => {
  const response = await request.get("/today");

  expect(response.headers()["permissions-policy"]).toContain("camera=(self)");
});
