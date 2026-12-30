import { randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { describe, expect, it, vi } from "vitest";
import { pressAsOwner, signInAs } from "../_test-utils/brand-member";
import { getBrandDomain } from "../brands/domains/actions";
import { customAddress } from "../brands/pages/address";
import { findLiveSite } from "../brands/sites/get-site";
import {
  checkOwnDomain,
  connectOwnDomain,
  disconnectOwnDomain,
  getOwnDomain,
} from "../people/addresses/own-domain";
import { domainProof, dueDomains, refreshDomain } from "./lifecycle";

vi.mock("node:dns/promises", () => ({ resolveTxt: vi.fn() }));

function fakeVercel(hostname: string) {
  vi.stubEnv("BRAND_DOMAINS_TOKEN", "fake");
  vi.stubEnv("VERCEL_PROJECT_ID_SITES", "sites");
  vi.stubEnv("PEOPLE_DOMAINS_TOKEN", "fake");
  vi.stubEnv("VERCEL_PROJECT_ID_PEOPLE", "people");
  vi.stubEnv("VERCEL_ORG_ID", "team");
  const changes: string[] = [];
  const state = { attached: false, down: false, verified: false };

  vi.stubGlobal("fetch", async (url: URL, init: RequestInit) => {
    const path = url.pathname;

    if (state.down) {
      return Response.json({}, { status: 503 });
    }

    if (init.method !== "GET") {
      changes.push(`${init.method} ${path}`);
    }

    if (path.endsWith("/config")) {
      return Response.json({
        misconfigured: false,
        recommendedCNAME: [
          { rank: 2, value: "alternate.example." },
          { rank: 1, value: "chosen.example." },
        ],
        recommendedIPv4: [{ rank: 1, value: ["192.0.2.1"] }],
      });
    }

    if (init.method === "DELETE") {
      state.attached = false;
      return Response.json({});
    }

    if (path.endsWith("/verify")) {
      state.verified = true;
    }

    if (path.endsWith("/domains")) {
      state.attached = true;
    }

    if (!state.attached) {
      return Response.json({}, { status: 404 });
    }

    return Response.json({
      name: hostname,
      verification: state.verified
        ? []
        : [{ domain: "_vercel.elmpond.com", type: "TXT", value: "provider-proof" }],
      verified: state.verified,
    });
  });

  return { changes, state };
}

describe("Custom domains", () => {
  it("requires a subscription, fresh exact TXT and working DNS before routing and detaches only the project host", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;
    const hostname = `learn.${randomUUID()}.com`;
    const { changes } = fakeVercel(hostname);
    const action = { input: { hostname }, kind: "connectDomain" as const };

    const connect = () => pressAsOwner({ action, organizationId, owner });

    await expect(connect()).resolves.toMatchObject({ status: "refused" });

    await subscriptionFixture({ plan: "brand", referenceId: organizationId });

    await expect(connect()).resolves.toStrictEqual({ status: "done" });

    const where = { organizationId } satisfies Filter<"siteDomains">;
    const row = foundRow(await db.query.siteDomains.findFirst({ where }));
    const { id } = row;

    const due = () =>
      db
        .update(tables.siteDomains)
        .set({ checkedAt: null })
        .where(matching.siteDomains(where))
        .returning()
        .then(foundRow);

    vi.mocked(resolveTxt).mockResolvedValue([["former-owner"]]);

    await expect(refreshDomain(id)).resolves.toBe("proof");
    expect(changes).toStrictEqual([]);

    const proof = domainProof(row);

    vi.mocked(resolveTxt).mockImplementation(async (name) =>
      name === proof.name ? [[proof.value]] : [],
    );

    await due();
    await Promise.all([refreshDomain(id), refreshDomain(id)]);

    expect(changes).toStrictEqual(["POST /v10/projects/sites/domains"]);

    await expect(getBrandDomain(organizationId)).resolves.toMatchObject({
      domain: {
        records: [
          { ...proof, isDone: true },
          { isDone: false, type: "TXT", value: "provider-proof" },
          { isDone: true, type: "CNAME", value: "chosen.example." },
        ],
        state: "waiting",
      },
    });

    await expect(findLiveSite(hostname)).resolves.toBeNull();

    vi.mocked(resolveTxt).mockImplementation(async (name) =>
      name === proof.name ? [[proof.value]] : [["provider-proof"]],
    );

    await due();

    await expect(refreshDomain(id)).resolves.toBe("live");
    await expect(findLiveSite(hostname)).resolves.toMatchObject({ organizationId });

    vi.mocked(resolveTxt).mockResolvedValue([]);
    await due();

    await expect(refreshDomain(id)).resolves.toBe("failing");

    await db
      .update(tables.siteDomains)
      .set({ checkedAt: null, failingSince: new Date(Date.now() - 3 * MS_PER_DAY) })
      .where(matching.siteDomains(where));

    await expect(refreshDomain(id)).resolves.toBe("removed");
    await expect(findLiveSite(hostname)).resolves.toBeNull();

    expect(changes).toStrictEqual([
      "POST /v10/projects/sites/domains",
      `POST /v9/projects/sites/domains/${hostname}/verify`,
      `DELETE /v9/projects/sites/domains/${hostname}`,
    ]);
  });

  it("gives an address two companies ask for to the one that proves it, and frees it even when Vercel was down", async () => {
    const hostname = `learn.${randomUUID()}.com`;
    const { changes, state } = fakeVercel(hostname);
    const [first, second] = await Promise.all([brandSiteFixture(), brandSiteFixture()]);

    const [mine, theirs] = await Promise.all(
      [first, second].map(async ({ organization }) => {
        await subscriptionFixture({ plan: "brand", referenceId: organization.id });

        return db
          .insert(tables.siteDomains)
          .values({ challenge: randomUUID(), hostname, organizationId: organization.id })
          .returning()
          .then(foundRow);
      }),
    );

    if (!mine || !theirs) {
      throw new Error("Missing addresses");
    }

    const proofs = [mine, theirs].map((row) => [domainProof(row).value]);
    vi.mocked(resolveTxt).mockImplementation(async () => [...proofs, ["provider-proof"]]);

    await expect(refreshDomain(mine.id)).resolves.toBe("live");
    await expect(refreshDomain(theirs.id)).resolves.toBe("taken");
    await expect(findLiveSite(hostname)).resolves.toMatchObject({ slug: first.organization.slug });

    const organizationId = first.organization.id;
    const action = { input: { id: mine.id }, kind: "disconnectDomain" as const };
    state.down = true;

    await expect(
      pressAsOwner({ action, organizationId, owner: first.owner }),
    ).resolves.toStrictEqual({ status: "done" });

    await expect(findLiveSite(hostname)).resolves.toBeNull();

    await expect(getBrandDomain(organizationId)).resolves.toMatchObject({
      domain: { state: "removing" },
    });

    state.down = false;

    await expect(refreshDomain(mine.id)).resolves.toBe("removed");

    await expect(getBrandDomain(organizationId)).resolves.toStrictEqual({
      domain: null,
      status: "ready",
    });

    expect(changes.at(-1)).toBe(`DELETE /v9/projects/sites/domains/${hostname}`);

    await db
      .update(tables.siteDomains)
      .set({ checkedAt: null })
      .where(eq(tables.siteDomains.id, theirs.id));

    await expect(refreshDomain(theirs.id)).resolves.toBe("live");
  });

  it("connects a subscriber's domain to the people's project, never one a company proved", async () => {
    const hostname = `me.${randomUUID()}.com`;
    const { changes } = fakeVercel(hostname);
    const [{ organization }, user] = await Promise.all([brandSiteFixture(), userFixture()]);
    const userId = user.id;
    await signInAs(user);

    await expect(connectOwnDomain(hostname)).resolves.toStrictEqual({ status: "unpaid" });
    await expect(connectOwnDomain("ana.zoonk.com")).resolves.toStrictEqual({ status: "invalid" });

    const subscription = await subscriptionFixture({ plan: "plus", referenceId: userId });

    const [company] = await db
      .insert(tables.siteDomains)
      .values({
        challenge: randomUUID(),
        hostname,
        organizationId: organization.id,
        provedAt: new Date(),
      })
      .returning();

    await expect(connectOwnDomain(hostname)).resolves.toStrictEqual({ status: "taken" });

    await db.delete(tables.siteDomains).where(eq(tables.siteDomains.id, foundRow([company]).id));

    const asked = await Promise.all([connectOwnDomain(hostname), connectOwnDomain(hostname)]);

    expect(asked.map(({ status }) => status).toSorted()).toStrictEqual(["added", "full"]);

    const row = foundRow(await db.query.siteDomains.findFirst({ where: { userId } }));

    vi.mocked(resolveTxt).mockResolvedValue([[domainProof(row).value], ["provider-proof"]]);

    await expect(checkOwnDomain()).resolves.toStrictEqual({ status: "live" });

    expect(changes).toStrictEqual([
      "POST /v10/projects/people/domains",
      `POST /v9/projects/people/domains/${hostname}/verify`,
    ]);

    await signInAs(await userFixture());

    await expect(disconnectOwnDomain(row.id)).resolves.toStrictEqual({ status: "gone" });

    await signInAs(user);

    await expect(getOwnDomain()).resolves.toMatchObject({ domain: { hostname, state: "live" } });

    await db.delete(tables.subscriptions).where(eq(tables.subscriptions.id, subscription.id));

    await expect(checkOwnDomain()).resolves.toStrictEqual({ status: "removed" });
    await expect(getOwnDomain()).resolves.toStrictEqual({ domain: null, status: "ready" });

    expect(changes.at(-1)).toBe(`DELETE /v9/projects/people/domains/${hostname}`);
  });

  it("detaches a closed account's domain after its owner is gone", async () => {
    const hostname = `me.${randomUUID()}.com`;
    const { changes } = fakeVercel(hostname);

    const row = foundRow(
      await db
        .insert(tables.siteDomains)
        .values({
          challenge: randomUUID(),
          hostname,
          provedAt: new Date(),
          removeOwedAt: new Date(),
        })
        .returning(),
    );

    await expect(dueDomains()).resolves.toContainEqual({ id: row.id });
    await expect(refreshDomain(row.id)).resolves.toBe("removed");

    expect(changes).toStrictEqual([`DELETE /v9/projects/people/domains/${hostname}`]);
  });

  it("never delegates platform names, public suffixes, credentials or wildcards", () => {
    for (const host of [
      "zoonk.app",
      "zoonk.com",
      "www.zoonk.com",
      "a.b.zoonk.com",
      "a.zoonk.dev",
      "ana.zoonk.me",
      "other.vercel.app",
      "co.uk",
      "*.elmpond.com",
      "user@elmpond.com",
      "elmpond.com:4000",
      "127.0.0.1",
      "a.localhost",
    ]) {
      expect(customAddress(host)).toBeNull();
    }

    expect(customAddress("LEARN.Elmpond.com.")?.hostname).toBe("learn.elmpond.com");
  });
});
