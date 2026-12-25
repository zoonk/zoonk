import { randomUUID } from "node:crypto";
import {
  BRANDS_CLI_CLIENT_ID,
  BRAND_PROPOSE_SCOPE,
  BRAND_READ_SCOPE,
} from "@zoonk/auth/brand-access-contract";
import { db, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { organizationFixture } from "@zoonk/testing/fixtures/orgs";
import { subscriptionFixture } from "@zoonk/testing/fixtures/subscriptions";
import { headers } from "next/headers";
import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { connectedToolFixture } from "../../../../../../../packages/auth/src/_test-utils/brand-tools";
import { cliTokenFixture } from "../../../../../../../packages/auth/src/_test-utils/cli-tokens";
import { GET, POST } from "./route";

vi.mock("@better-auth/cimd/node", async () => {
  const { fetchToolMetadata } =
    await import("../../../../../../../packages/auth/src/_test-utils/brand-tools");

  return { fetchClientMetadataResource: fetchToolMetadata };
});

async function send(address: string, { body, token }: { body?: unknown; token?: string } = {}) {
  const url = new URL(`/v1/companies${address}`, "http://localhost:4000");

  const request = new NextRequest(url, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    ...(body === undefined ? {} : { body: JSON.stringify(body), method: "POST" }),
  });

  vi.mocked(headers).mockResolvedValue(request.headers);
  const path = url.pathname.split("/").slice(3).filter(Boolean);
  const handler = body === undefined ? GET : POST;
  const response = await handler(request, { params: Promise.resolve({ path }) });
  return { body: await response.json(), status: response.status };
}

async function connected() {
  const site = await brandSiteFixture();
  const organizationId = site.organization.id;

  await subscriptionFixture({ plan: "company", referenceId: organizationId });

  const { accessToken: token } = await connectedToolFixture({ organizationId, user: site.owner });
  return { site, slug: site.organization.slug, token };
}

async function openedTeam() {
  const { site, slug } = await connected();
  const address = `team-${randomUUID()}`;

  const { id: organizationId } = await organizationFixture({
    kind: "teams",
    name: address,
    slug: `teams-${randomUUID()}`,
  });

  await db
    .insert(tables.teamsCompanies)
    .values({
      address,
      aiProposes: true,
      country: "US",
      languages: ["en"],
      organizationId,
      timeZone: "UTC",
    });

  const day = new Date("2026-01-05");

  const { id: personId } = foundRow(
    await db
      .insert(tables.teamsPeople)
      .values({
        approvedAt: day,
        email: site.owner.email,
        id: randomUUID(),
        name: "Dana",
        organizationId,
        role: "owns",
        userId: site.owner.id,
      })
      .returning(),
  );

  await db.insert(tables.teamsStays).values({ fromDay: day, organizationId, personId });

  const { accessToken: token } = await cliTokenFixture({
    clientId: BRANDS_CLI_CLIENT_ID,
    scopes: [BRAND_READ_SCOPE, BRAND_PROPOSE_SCOPE, "offline_access"],
    user: site.owner,
  });

  return { address, organizationId, slug, token };
}

describe("the companies API", () => {
  it("reads numbers and choices from the address, and an id from the path", async () => {
    const { site, slug, token } = await connected();

    await expect(
      send(`/${slug}/problems?days=7&answered=true&page=2`, { token }),
    ).resolves.toStrictEqual({ body: { nextPage: null, problems: [] }, status: 200 });

    await expect(
      send(`/${slug}/courses/${site.answer.course.id}`, { token }),
    ).resolves.toMatchObject({ body: { id: site.answer.course.id }, status: 200 });

    await expect(send(`/${slug}/problems?days=many`, { token })).resolves.toMatchObject({
      body: { error: { code: "INVALID" } },
      status: 400,
    });
  });

  it("stores a suggestion, and lists the companies the token works for", async () => {
    const { site, slug, token } = await connected();
    const change = { id: site.answer.course.id, model: "Course", set: { title: "Get paid" } };

    await expect(
      send(`/${slug}/changes`, { body: { fixes: [{ changes: [change] }] }, token }),
    ).resolves.toMatchObject({ body: { published: false }, status: 200 });

    await expect(send("", { token })).resolves.toMatchObject({
      body: { companies: [{ slug, yourRole: "owner" }] },
      status: 200,
    });
  });

  it("lists pages alone unless the request asks for teams", async () => {
    const { address, organizationId, slug, token } = await openedTeam();
    const listed = await send("", { token });

    expect(listed.body.companies).toStrictEqual([expect.objectContaining({ slug })]);

    await expect(send("?product=teams", { token })).resolves.toMatchObject({
      body: { companies: [{ id: organizationId, slug: address, yourRole: "owner" }] },
    });

    await expect(send("?product=schools", { token })).resolves.toMatchObject({ status: 400 });
  });

  it("sends a team with no plan to its own bill, not to a page it doesn't have", async () => {
    const { address, organizationId, token } = await openedTeam();
    const refused = await send(`/${organizationId}/requests`, { body: {}, token });

    expect(refused.status).toBe(402);
    expect(new URL(refused.body.error.url).pathname).toBe(`/c/${address}/settings/billing`);
    expect(refused.body.error.message).not.toContain("page");
  });

  it("refuses without a token, for another company and at an address nothing has", async () => {
    const [{ slug, token }, other] = await Promise.all([connected(), brandSiteFixture()]);

    const answers = await Promise.all([
      send(`/${slug}/people`),
      send(""),
      send(`/${slug}/changes`, { body: {} }),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([401, 401, 401]);

    await expect(send(`/${other.organization.slug}/people`, { token })).resolves.toMatchObject({
      status: 404,
    });

    await expect(send(`/${slug}/approvals`, { body: {}, token })).resolves.toMatchObject({
      status: 404,
    });
  });
});
