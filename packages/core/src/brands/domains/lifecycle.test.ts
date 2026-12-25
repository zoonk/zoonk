import { randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { type Filter, db, eq, foundRow, matching, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { MS_PER_DAY } from "@zoonk/utils/date";
import { afterEach, describe, expect, it, vi } from "vitest";
import { pressAsOwner } from "../../_test-utils/brand-member";
import { customHostname } from "../pages/address";
import { findLiveSite } from "../sites/get-site";
import { getBrandDomain } from "./actions";
import { domainProof, refreshDomain } from "./lifecycle";

vi.mock("node:dns/promises", () => ({ resolveTxt: vi.fn() }));

function fakeVercel(hostname: string) {
  vi.stubEnv("BRAND_DOMAINS_TOKEN", "fake");
  vi.stubEnv("VERCEL_PROJECT_ID_SITES", "sites");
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
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("requires a subscription, fresh exact TXT and working DNS before routing and detaches only the project host", async () => {
    const { organization, owner } = await brandSiteFixture();
    const organizationId = organization.id;
    const hostname = `learn.${randomUUID()}.com`;
    const { changes } = fakeVercel(hostname);
    const action = { input: { hostname }, kind: "connectDomain" as const };

    const connect = () => pressAsOwner({ action, organizationId, owner });

    await expect(connect()).resolves.toMatchObject({ status: "refused" });

    await db
      .insert(tables.subscriptions)
      .values({ plan: "brand", referenceId: organizationId, status: "active" });

    await expect(connect()).resolves.toStrictEqual({ status: "done" });

    const where = { organizationId } satisfies Filter<"brandDomains">;
    const row = foundRow(await db.query.brandDomains.findFirst({ where }));
    const { id } = row;

    const due = () =>
      db
        .update(tables.brandDomains)
        .set({ checkedAt: null })
        .where(matching.brandDomains(where))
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
      records: [
        proof,
        { type: "TXT", value: "provider-proof" },
        { type: "CNAME", value: "chosen.example." },
      ],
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
      .update(tables.brandDomains)
      .set({ checkedAt: null, failingSince: new Date(Date.now() - 3 * MS_PER_DAY) })
      .where(matching.brandDomains(where));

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
        await db
          .insert(tables.subscriptions)
          .values({ plan: "brand", referenceId: organization.id, status: "active" });

        return db
          .insert(tables.brandDomains)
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

    await expect(getBrandDomain(organizationId)).resolves.toMatchObject({ status: "removing" });

    state.down = false;

    await expect(refreshDomain(mine.id)).resolves.toBe("removed");
    await expect(getBrandDomain(organizationId)).resolves.toStrictEqual({ status: "empty" });

    expect(changes.at(-1)).toBe(`DELETE /v9/projects/sites/domains/${hostname}`);

    await db
      .update(tables.brandDomains)
      .set({ checkedAt: null })
      .where(eq(tables.brandDomains.id, theirs.id));

    await expect(refreshDomain(theirs.id)).resolves.toBe("live");
  });

  it("never delegates platform names, public suffixes, credentials or wildcards", () => {
    for (const host of [
      "zoonk.app",
      "zoonk.com",
      "a.zoonk.com",
      "a.zoonk.dev",
      "other.vercel.app",
      "co.uk",
      "*.elmpond.com",
      "user@elmpond.com",
      "elmpond.com:4000",
      "127.0.0.1",
      "a.localhost",
    ]) {
      expect(customHostname(host)).toBeNull();
    }

    expect(customHostname("LEARN.Elmpond.com.")).toBe("learn.elmpond.com");
  });
});
