import { type BrowserContext } from "@playwright/test";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { auth } from "../../../packages/auth/src/testing";
import { db, eq, tables } from "../../../packages/db/src/index";

const PASSWORD = "password123";

/** Signs a new person in on this app's own address, where only a one-time token does in production. */
export async function signInNewPerson({
  baseURL,
  context,
  name,
}: {
  baseURL: string | undefined;
  context: BrowserContext;
  name: string;
}): Promise<string> {
  const tag = uniqueTag();
  // Anybody can have an address at it, so it's no company's own.
  const email = `teams-${tag}@example.com`;

  const { headers } = await auth.api.signUpEmail({
    body: { email, name, password: PASSWORD, username: `t_${tag}` },
    returnHeaders: true,
  });

  // Every way in proves it, and a password alone, which only a test has, doesn't.
  await db.update(tables.users).set({ emailVerified: true }).where(eq(tables.users.email, email));

  const cookies = headers.getSetCookie().map((entry) => {
    const [pair = ""] = entry.split(";");
    const index = pair.indexOf("=");
    const [cookie, value] = [pair.slice(0, index), pair.slice(index + 1)];
    return { httpOnly: entry.includes("HttpOnly"), name: cookie, url: baseURL ?? "", value };
  });

  await context.addCookies(cookies);
  return email;
}
