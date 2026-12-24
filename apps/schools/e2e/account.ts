import { type BrowserContext } from "@playwright/test";
import { uniqueTag } from "@zoonk/e2e/unique-tag";
import { auth } from "../../../packages/auth/src/testing";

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
}) {
  const tag = uniqueTag();
  const email = `schools-${tag}@zoonk.test`;

  const { headers, response } = await auth.api.signUpEmail({
    body: { email, name, password: PASSWORD, username: `s_${tag}` },
    returnHeaders: true,
  });

  const cookies = headers.getSetCookie().map((entry) => {
    const [pair = ""] = entry.split(";");
    const index = pair.indexOf("=");
    const [cookie, value] = [pair.slice(0, index), pair.slice(index + 1)];
    return { httpOnly: entry.includes("HttpOnly"), name: cookie, url: baseURL ?? "", value };
  });

  await context.addCookies(cookies);
  return { email, id: response.user.id };
}
