import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { describe, expect, it, vi } from "vitest";
import { sessionReader } from "./session-reader";
import { auth as testAuth } from "./testing";

vi.mock("next/headers", () => ({ cookies: vi.fn(), headers: vi.fn() }));

const { auth } = await import("./auth");

async function signUp() {
  const { headers, response } = await testAuth.api.signUpEmail({
    body: { email: `${randomUUID()}@zoonk.test`, name: "Ana", password: randomUUID() },
    returnHeaders: true,
  });

  const cookies = headers.getSetCookie().map((cookie) => cookie.split(";")[0] ?? "");
  return { cookies, token: response.token ?? "", userId: response.user.id };
}

function readBoth(headers: Headers) {
  return Promise.all([auth.api.getSession({ headers }), sessionReader.api.getSession({ headers })]);
}

describe("Reading a session without the full instance", () => {
  it("answers as the full instance does, with every field somebody can have", async () => {
    const { cookies, token, userId } = await signUp();

    await Promise.all([
      db
        .update(tables.users)
        .set({
          banExpires: new Date("2030-01-01"),
          banReason: "spam",
          banned: true,
          image: "https://zoonk.test/ana.png",
          isAnonymous: true,
          role: "admin",
          stripeCustomerId: `cus_${userId}`,
          username: `ana_${userId.slice(0, 8)}`,
        })
        .where(eq(tables.users.id, userId)),
      db
        .update(tables.sessions)
        .set({
          activeOrganizationId: randomUUID(),
          impersonatedBy: randomUUID(),
          signedInWith: "email",
        })
        .where(eq(tables.sessions.userId, userId)),
    ]);

    const [sessionCookie = ""] = cookies;

    // The browser's copy of the session, the database's, and a phone's token.
    const [copied, stored, sentByPhone] = await Promise.all([
      readBoth(new Headers({ cookie: cookies.join("; ") })),
      readBoth(new Headers({ cookie: sessionCookie })),
      readBoth(new Headers({ authorization: `Bearer ${token}` })),
    ]);

    for (const [full, reader] of [copied, stored, sentByPhone]) {
      expect(full?.user.id).toBe(userId);
      expect(reader).toStrictEqual(full);
    }

    expect(stored[1]?.user).toMatchObject({ banned: true, isAnonymous: true, role: "admin" });
  });

  it("refuses a session that ended, a forged cookie and no cookie", async () => {
    const { cookies, token, userId } = await signUp();
    const [sessionCookie = ""] = cookies;
    const forged = sessionCookie.replace(token, randomUUID());

    await db
      .update(tables.sessions)
      .set({ expiresAt: new Date(Date.now() - 1000) })
      .where(eq(tables.sessions.userId, userId));

    const answers = await Promise.all([
      sessionReader.api.getSession({ headers: new Headers({ cookie: sessionCookie }) }),
      sessionReader.api.getSession({ headers: new Headers({ cookie: forged }) }),
      sessionReader.api.getSession({ headers: new Headers() }),
    ]);

    expect(answers).toStrictEqual([null, null, null]);
  });
});
