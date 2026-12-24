import { findOnBrandSite } from "@zoonk/ai/tasks/brands/find-on-brand-site";
import { prisma } from "@zoonk/db";
import { type BrandDocumentAudience } from "@zoonk/db/enums";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { productFixture } from "@zoonk/testing/fixtures/products";
import { Response, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { getRun } from "workflow/api";
import { taskResult } from "../../_test-utils/recorded-outputs";
import { startDocumentReading } from "./start-document-reading";

vi.mock("undici", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  fetch: vi.fn(),
}));

vi.mock("@zoonk/ai/tasks/brands/find-on-brand-site", () => ({ findOnBrandSite: vi.fn() }));

const WORDS = "Count the links on the old chain, then set the new one beside it. ".repeat(3);

async function addressOf(audience: BrandDocumentAudience) {
  const { organization } = await brandSiteFixture();

  await prisma.subscription.create({
    data: { plan: "brand", referenceId: organization.id, status: "active" },
  });

  return prisma.brandDocument.create({
    data: {
      audience,
      organizationId: organization.id,
      origin: "site",
      title: "halden.example/help",
      url: "https://halden.example/help",
    },
  });
}

async function read(documentId: string) {
  const runId = await startDocumentReading({ id: documentId, input: { documentId }, revision: 0 });
  await getRun(runId).returnValue;

  return prisma.brandDocument.findUniqueOrThrow({
    include: { _count: { select: { sources: true } } },
    where: { id: documentId },
  });
}

describe("reading a company's document", () => {
  it("reads its address and is ready", async () => {
    vi.mocked(fetch).mockImplementation(async (input) =>
      input === "https://halden.example/help"
        ? new Response(`<main><h1>Help</h1><p>${WORDS}</p></main>`, {
            headers: { "content-type": "text/html" },
          })
        : new Response("", { status: 404 }),
    );

    const { id } = await addressOf("public");

    await expect(read(id)).resolves.toMatchObject({
      _count: { sources: 1 },
      problem: null,
      runId: null,
      state: "ready",
    });
  });

  it("says why when the site keeps us out", async () => {
    vi.mocked(fetch).mockImplementation(async () => new Response("", { status: 403 }));
    const { id } = await addressOf("team");

    await expect(read(id)).resolves.toMatchObject({ problem: "blocked", state: "failed" });
  });

  it("finds the products of a website before its company pays, and reads the rest once it does", async () => {
    const { organization } = await brandSiteFixture();
    const domain = `halden-${organization.id}.example`;
    const host = `shop.${domain}`;
    const url = `https://${host}`;
    await prisma.organization.update({ data: { domain }, where: { id: organization.id } });

    vi.mocked(fetch).mockImplementation(async (input) =>
      [url, `${url}/`].includes(input as string)
        ? new Response(
            `<main><h1>Halden Rentals</h1><p>Rent a bike by the day. ${WORDS}</p></main>`,
            { headers: { "content-type": "text/html" } },
          )
        : new Response("", { status: 404 }),
    );

    vi.mocked(findOnBrandSite).mockResolvedValue(
      taskResult({
        company: null,
        customersGet: "They rent a bike, and can add cover.",
        products: [
          {
            customersKnow: "",
            lines: { en: "Bikes to rent by the day." },
            name: "Halden Rentals",
            quote: "Rent a bike by the day.",
          },
          {
            customersKnow: "",
            lines: { en: "Insurance for a rented bike." },
            name: "Halden Cover",
            quote: "We cover any bike.",
          },
        ],
      }),
    );

    const { id } = await prisma.brandDocument.create({
      data: { organizationId: organization.id, origin: "site", title: host, url },
    });

    // It left with this website once, so finding it again is the only way back.
    await productFixture({
      archivedAt: new Date(),
      name: "Halden Rentals",
      normalizedName: "haldenrentals",
      organizationId: organization.id,
      websiteDocumentId: id,
    });

    const website = await read(id);

    expect(website).toMatchObject({
      _count: { sources: 1 },
      findings: { products: [{ name: "Halden Rentals", website: url }] },
      state: "ready",
    });

    expect(website.nextReadAt?.getTime()).toBeLessThanOrEqual(Date.now());
  });

  it("reads the whole help center of a company setting up, once its front page leads back to it", async () => {
    const { organization } = await brandSiteFixture({ site: { state: "found" } });
    const domain = `halden-${organization.id}.example`;
    const url = `https://halden-${organization.id}.zendesk.com`;
    const pages = Array.from({ length: 7 }, (_, index) => `${url}/hc/page-${index}`);

    await prisma.organization.update({
      data: { brandSite: { update: { linkedSites: [url] } }, domain },
      where: { id: organization.id },
    });

    vi.mocked(fetch).mockImplementation(async (input) => {
      const isFront = [url, `${url}/`].includes(input as string);

      const links = isFront
        ? [`https://${domain}`, ...pages].map((href) => `<a href="${href}">${href}</a>`).join(" ")
        : "";

      return isFront || pages.includes(input as string)
        ? new Response(`<main><h1>${input as string}</h1><p>${WORDS}</p>${links}</main>`, {
            headers: { "content-type": "text/html" },
          })
        : new Response("", { status: 404 });
    });

    vi.mocked(findOnBrandSite).mockResolvedValue(
      taskResult({ company: null, customersGet: "", products: [] }),
    );

    const { id } = await prisma.brandDocument.create({
      data: { organizationId: organization.id, origin: "site", title: "Help", url },
    });

    await expect(read(id)).resolves.toMatchObject({
      _count: { sources: pages.length + 1 },
      provedDomain: new URL(url).hostname,
      state: "ready",
    });
  });

  it.each(["ready", "found"] as const)(
    "reads nothing of a website nobody showed is the company's before it pays (%s)",
    async (state) => {
      const { organization } = await brandSiteFixture({ site: { state } });

      const { id } = await prisma.brandDocument.create({
        data: {
          organizationId: organization.id,
          origin: "site",
          title: "velocino.example",
          url: "https://velocino.example",
        },
      });

      vi.mocked(fetch).mockImplementation(
        async () =>
          new Response(`<main>${WORDS}</main>`, { headers: { "content-type": "text/html" } }),
      );

      await expect(read(id)).resolves.toMatchObject({
        _count: { sources: 0 },
        findings: null,
        problem: null,
        readAt: null,
        state: "ready",
      });
    },
  );
});
