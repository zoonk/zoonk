import { type BrowserContext, type Page } from "@playwright/test";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { auth } from "../../../packages/auth/src/testing";

const PASSWORD = "password123";

type Device = { baseURL: string | undefined; context: BrowserContext };

async function keepSession({ baseURL, context }: Device, headers: Headers) {
  const cookies = headers.getSetCookie().map((entry) => {
    const [pair = ""] = entry.split(";");
    const index = pair.indexOf("=");
    const [cookie, value] = [pair.slice(0, index), pair.slice(index + 1)];
    return { httpOnly: entry.includes("HttpOnly"), name: cookie, url: baseURL ?? "", value };
  });

  await context.addCookies(cookies);
}

/** Signs a new person in on this app's own address, where only a one-time token does in production. */
export async function signInNewPerson({ name, ...device }: Device & { name: string }) {
  const tag = uniqueTag();
  const email = `schools-${tag}@zoonk.test`;

  const { headers, response } = await auth.api.signUpEmail({
    body: { email, name, password: PASSWORD, username: `s_${tag}` },
    returnHeaders: true,
  });

  await keepSession(device, headers);
  return { email, id: response.user.id };
}

export async function signInAgain({ email, ...device }: Device & { email: string }) {
  const { headers } = await auth.api.signInEmail({
    body: { email, password: PASSWORD },
    returnHeaders: true,
  });

  await keepSession(device, headers);
}

/** Under the face of whoever is signed in. */
export async function pressLogOut(page: Page, name: string) {
  await page.getByRole("button", { name }).click();
  await page.getByRole("menuitem", { name: "Log out" }).click();
}
