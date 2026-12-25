import { randomUUID } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import {
  authorizeSite,
  endSiteLogins,
  readSiteToken,
  redeemSiteCode,
  revokeSiteToken,
  siteLoginState,
  startSiteGuest,
} from "./site-login";
import { auth } from "./testing";

vi.mock("@zoonk/auth", () => import("./testing"));

async function login() {
  const site = {
    domainId: randomUUID(),
    hostname: "learn.cedar.example",
    organizationId: randomUUID(),
    subscriptionId: randomUUID(),
    verifiedAt: new Date(),
  };

  const account = await auth.api.signUpEmail({
    body: { email: `${randomUUID()}@example.test`, name: "Ana", password: randomUUID() },
    returnHeaders: true,
  });

  const headers = new Headers({
    cookie: account.headers
      .getSetCookie()
      .map((value) => value.split(";")[0])
      .join("; "),
  });

  const { challenge, state, verifier } = siteLoginState();
  const code = await authorizeSite({ challenge, headers, site, state });

  if (!code) {
    throw new Error("Expected an authorization code");
  }

  return { code, site, userId: account.response.user.id, verifier };
}

describe("Site sign-in", () => {
  it("creates a guest whose credential works on just this host", async () => {
    const { site } = await login();
    const token = await startSiteGuest({ headers: new Headers(), site });

    if (!token) {
      throw new Error("Missing guest token");
    }

    await expect(readSiteToken({ site, token })).resolves.toMatchObject({
      user: { isAnonymous: true },
    });

    await expect(
      auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${token}` }) }),
    ).resolves.toBeNull();
  });

  it("requires the verifier and the exact registered callback", async () => {
    const stolen = await login();

    await expect(
      redeemSiteCode({ ...stolen, verifier: siteLoginState().verifier }),
    ).resolves.toBeNull();

    const redirected = await login();

    await expect(
      redeemSiteCode({ ...redirected, site: { ...redirected.site, hostname: "other.example" } }),
    ).resolves.toBeNull();
  });

  it("rejects replay and revokes the token issued for that code", async () => {
    const flow = await login();
    const token = await redeemSiteCode(flow);

    if (!token) {
      throw new Error("Missing access token");
    }

    await expect(redeemSiteCode(flow)).resolves.toBeNull();
    await expect(readSiteToken({ site: flow.site, token })).resolves.toBeNull();
  });

  it("ties a single-use code to a company, domain proof and live account session", async () => {
    const flow = await login();
    const { site, userId } = flow;
    const token = await redeemSiteCode(flow);

    if (!token) {
      throw new Error("Missing access token");
    }

    await expect(
      auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${token}` }) }),
    ).resolves.toBeNull();

    await expect(readSiteToken({ site, token })).resolves.toMatchObject({ user: { id: userId } });

    await expect(
      readSiteToken({ site: { ...site, organizationId: randomUUID() }, token }),
    ).resolves.toBeNull();

    await expect(
      readSiteToken({ site: { ...site, hostname: "other.example" }, token }),
    ).resolves.toBeNull();

    await expect(
      readSiteToken({ site: { ...site, domainId: randomUUID() }, token }),
    ).resolves.toBeNull();

    await expect(
      readSiteToken({ site: { ...site, subscriptionId: randomUUID() }, token }),
    ).resolves.toBeNull();

    await db.update(tables.users).set({ banned: true }).where(eq(tables.users.id, userId));

    await expect(readSiteToken({ site, token })).resolves.toBeNull();

    await db.update(tables.users).set({ banned: false }).where(eq(tables.users.id, userId));
    await db.delete(tables.sessions).where(eq(tables.sessions.userId, userId));

    await expect(readSiteToken({ site, token })).resolves.toBeNull();
  });

  it("ends one person's logins on one address, and nobody else's", async () => {
    const [flow, other] = await Promise.all([login(), login()]);

    const [token, otherToken] = await Promise.all([redeemSiteCode(flow), redeemSiteCode(other)]);

    if (!token || !otherToken) {
      throw new Error("Missing access token");
    }

    await endSiteLogins(db, { hostname: "learn.birch.example", userId: flow.userId });

    await expect(readSiteToken({ site: flow.site, token })).resolves.not.toBeNull();

    await endSiteLogins(db, { hostname: flow.site.hostname, userId: flow.userId });

    await expect(readSiteToken({ site: flow.site, token })).resolves.toBeNull();
    await expect(readSiteToken({ site: other.site, token: otherToken })).resolves.not.toBeNull();
  });

  it("still works the next day, but never after the account session ends", async () => {
    const flow = await login();
    const token = await redeemSiteCode(flow);

    if (!token) {
      throw new Error("Missing access token");
    }

    const { site, userId } = flow;
    const nextDay = new Date(Date.now() + MS_PER_DAY);
    vi.useFakeTimers({ toFake: ["Date"] });

    try {
      vi.setSystemTime(nextDay);

      await expect(readSiteToken({ site, token })).resolves.toMatchObject({ user: { id: userId } });

      await db
        .update(tables.sessions)
        .set({ expiresAt: nextDay })
        .where(eq(tables.sessions.userId, userId));

      await expect(readSiteToken({ site, token })).resolves.toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it("ends only this login when the learner signs out of a site", async () => {
    const flow = await login();
    const token = await redeemSiteCode(flow);

    if (!token) {
      throw new Error("Missing access token");
    }

    await revokeSiteToken({ site: flow.site, token });

    await expect(readSiteToken({ site: flow.site, token })).resolves.toBeNull();

    await expect(db.$count(tables.sessions, eq(tables.sessions.userId, flow.userId))).resolves.toBe(
      1,
    );
  });
});
