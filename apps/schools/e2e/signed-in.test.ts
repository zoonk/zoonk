import { expect, test } from "@zoonk/e2e/fixtures";
import { signInNewPerson } from "./account";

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
