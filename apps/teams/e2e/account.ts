import { type BrowserContext } from "@playwright/test";
import { readSetCookies } from "@zoonk/e2e/session-cookies";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { SESSION_HINT, SESSION_HINT_COOKIE } from "../../../packages/auth/src/session-hint";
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

  // A login leaves this beside the session, and the pages lay themselves out by it.
  const hint = { name: SESSION_HINT_COOKIE, url: baseURL ?? "", value: SESSION_HINT };
  await context.addCookies([...readSetCookies(headers, baseURL), hint]);
  return email;
}
