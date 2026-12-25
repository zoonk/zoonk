import { db, eq, tables } from "@zoonk/db";
import { NEWSLETTER_SECRET_HEADER } from "@zoonk/utils/shared-secret";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as acceptSignup } from "./route";

function signup({ email, secret }: { email: string; secret: string }) {
  return acceptSignup(
    new NextRequest("http://localhost/internal/newsletter", {
      body: JSON.stringify({ email, locale: "pt" }),
      headers: { "Content-Type": "application/json", [NEWSLETTER_SECRET_HEADER]: secret },
      method: "POST",
    }),
  );
}

describe("/internal/newsletter", () => {
  beforeEach(() => {
    vi.stubEnv("NEWSLETTER_SIGNUP_SECRET", "blog-secret");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stores an address the blog's server sends, once however it's written", async () => {
    const email = `Reader-${crypto.randomUUID()}@Example.com`;

    const [first, again] = await Promise.all([
      signup({ email, secret: "blog-secret" }),
      signup({ email: ` ${email.toUpperCase()} `, secret: "blog-secret" }),
    ]);

    expect([first.status, again.status]).toStrictEqual([204, 204]);

    await expect(
      db.query.newsletterSubscribers.findMany({
        columns: { locale: true, source: true },
        where: { email: email.toLowerCase() },
      }),
    ).resolves.toStrictEqual([{ locale: "pt", source: "blog" }]);
  });

  it("refuses a caller without the blog's secret, so BotID on the blog can't be skipped", async () => {
    const email = `forged-${crypto.randomUUID()}@example.com`;

    const response = await signup({ email, secret: "guess" });

    expect(response.status).toBe(401);

    await expect(
      db.$count(tables.newsletterSubscribers, eq(tables.newsletterSubscribers.email, email)),
    ).resolves.toBe(0);
  });
});
