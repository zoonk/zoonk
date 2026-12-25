import { randomUUID } from "node:crypto";
import { db, matching, tables } from "@zoonk/db";
import { expect, test } from "@zoonk/e2e/fixtures";
import { cleanupVerifications } from "./helpers/db";

const testEmails: string[] = [];

function createEmail(domain: string) {
  const email = `signup-policy-${randomUUID()}@${domain}`;
  testEmails.push(email);
  return email;
}

test.afterEach(async () => {
  await Promise.all([
    ...testEmails.map((email) => cleanupVerifications(email)),
    db.delete(tables.users).where(matching.users({ email: { in: [...testEmails] } })),
  ]);

  testEmails.length = 0;
});

test("returns a stable API error before creating an OTP for a new disposable account", async ({
  request,
}) => {
  const email = createEmail("mailinator.com");
  const response = await request.post("/v1/email-sign-in-codes", { data: { email } });

  expect(response.status()).toBe(400);

  await expect(response.json()).resolves.toMatchObject({
    error: { code: "DISPOSABLE_EMAIL_NOT_ALLOWED" },
  });

  await expect(
    db.query.verifications.findFirst({ where: { identifier: `sign-in-otp-${email}` } }),
  ).resolves.toBeUndefined();
});

test("rejects a valid previously issued code for a new disposable account", async ({ request }) => {
  const email = createEmail("yopmail.com");
  const code = "123456";

  await db
    .insert(tables.verifications)
    .values({
      expiresAt: new Date(Date.now() + 60_000),
      identifier: `sign-in-otp-${email}`,
      value: `${code}:0`,
    });

  const response = await request.post("/v1/sessions/email-code", { data: { code, email } });

  expect(response.status()).toBe(400);

  await expect(response.json()).resolves.toMatchObject({
    error: { code: "DISPOSABLE_EMAIL_NOT_ALLOWED" },
  });

  await expect(db.query.users.findFirst({ where: { email } })).resolves.toBeUndefined();
});
