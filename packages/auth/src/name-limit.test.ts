import { randomUUID } from "node:crypto";
import { db, foundRow } from "@zoonk/db";
import { describe, expect, it } from "vitest";
import { toCookieHeaders } from "./guests/_test-utils/guest-auth";
import { NAME_MAX_LENGTH, NAME_TOO_LONG_ERROR_CODE } from "./name-rules";
import { auth } from "./testing";

const PASSWORD = "name-limit-password";

function createEmail() {
  return `name-limit-${randomUUID()}@zoonk.test`;
}

async function signUp() {
  const email = createEmail();

  const { headers } = await auth.api.signUpEmail({
    body: { email, name: "Ana", password: PASSWORD },
    returnHeaders: true,
  });

  return { email, headers: toCookieHeaders(headers) };
}

describe("name limit", () => {
  it("refuses a sign-up whose name is past the limit", async () => {
    const email = createEmail();

    await expect(
      auth.api.signUpEmail({
        body: { email, name: "a".repeat(NAME_MAX_LENGTH + 1), password: PASSWORD },
      }),
    ).rejects.toMatchObject({ body: { code: NAME_TOO_LONG_ERROR_CODE }, statusCode: 400 });

    await expect(db.query.users.findFirst({ where: { email } })).resolves.toBeUndefined();
  });

  it("refuses a name sent to Better Auth's update endpoint as anything but text", async () => {
    const { email, headers } = await signUp();

    await expect(
      auth.api.updateUser({
        body: { name: { set: "a".repeat(NAME_MAX_LENGTH + 1) } } as never,
        headers,
      }),
    ).rejects.toMatchObject({ statusCode: 400 });

    await expect(
      db.query.users.findFirst({ where: { email } }).then(foundRow),
    ).resolves.toMatchObject({ name: "Ana" });
  });
});
