import { type BrandPageKind } from "@zoonk/ai/tasks/research/brand-page-kind";
import { Response as PageResponse, fetch } from "undici";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { readJudgedPage } from "./inspected-page";
import { type ProductSites, chooseProductSites, toPageKindKey } from "./product-proofs";
import { inspectProductSites, isOfficialPage, needsOwnerJudgment } from "./product-sites";

function requestedUrl(input: Parameters<typeof fetch>[0]): string {
  if (typeof input === "string") {
    return input;
  }

  return "href" in input ? input.href : input.url;
}

type Page = { links?: { name?: string; url: string }[]; shell?: boolean; title?: string };
type Served = Page | string[] | { redirect: string } | "refused";

/** Enough body text for a product page to count as one research can read. */
const TEXT = "<p>Orbit Notes keeps your notes in sync. </p>".repeat(20);

function toPage(served: Page | string[]): Page {
  return Array.isArray(served) ? { links: served.map((url) => ({ url })) } : served;
}

/** Serves each address's page or a redirect; "refused" is a bot block, anything else a 404. */
function serve(pages: Record<string, Served>) {
  vi.mocked(fetch).mockImplementation(async (input) => {
    const served = pages[requestedUrl(input)];

    if (!served) {
      return new PageResponse("", { status: 404 });
    }

    if (served === "refused") {
      return new PageResponse("Access Denied", { status: 403 });
    }

    if ("redirect" in served) {
      return new PageResponse(null, { headers: { location: served.redirect }, status: 302 });
    }

    const { links = [], shell = false, title = "" } = toPage(served);

    const anchors = links
      .map((link) => `<a href="${link.url}">${link.name ?? "link"}</a>`)
      .join("");

    const body = shell ? "<p>Help</p>" : TEXT;

    return new PageResponse(
      `<html><head><title>${title}</title></head><body>${body}${anchors}</body></html>`,
      { headers: { "content-type": "text/html" } },
    );
  });
}

/** The brand-page judgment as a function of the page's address. */
type Judge = (url: string) => BrandPageKind;

const judgeNothing: Judge = () => "other";

async function tie({
  brandUrl,
  judge = judgeNothing,
  makerUrls = [],
  officialDomains = [],
  productUrls = ["https://orbit.example/"],
}: {
  brandUrl: string | null;
  judge?: Judge;
  makerUrls?: string[];
  officialDomains?: string[];
  productUrls?: string[];
}) {
  const inspection = await inspectProductSites({
    brandName: "Lumen",
    brandUrl,
    makerUrls,
    officialDomains,
    productName: "Orbit Notes",
    productUrls,
  });

  const kinds = Object.fromEntries(
    inspection.pages.map(({ brand, page }) => [
      toPageKindKey({ brand, url: page.url }),
      judge(page.url),
    ]),
  );

  return { inspection, sites: chooseProductSites({ inspection, kinds })?.sites ?? null };
}

function judgeAs(kinds: Record<string, BrandPageKind>): Judge {
  return (url) => kinds[url] ?? "other";
}

describe(inspectProductSites, () => {
  beforeEach(() => {
    vi.mocked(fetch).mockReset();
  });

  it("ties a single-product maker whose homepage is the product", async () => {
    serve({ "https://orbit.example/": [] });

    const { inspection, sites } = await tie({ brandUrl: "https://orbit.example/" });

    expect(sites).toMatchObject({ brand: { domain: "orbit.example" } });
    expect(inspection.pages).toStrictEqual([]);
  });

  it("ties a product page on the brand's domain only when it is the brand's own page about it", async () => {
    serve({ "https://lumen.example/": [], "https://lumen.example/orbit": [] });
    const productUrls = ["https://lumen.example/orbit"];

    await expect(tie({ brandUrl: "https://lumen.example/", productUrls })).resolves.toMatchObject({
      sites: null,
    });

    const judged = await tie({
      brandUrl: "https://lumen.example/",
      judge: judgeAs({ "https://lumen.example/orbit": "makesThisProduct" }),
      productUrls,
    });

    expect(judged.sites).toMatchObject({
      brand: { domain: "lumen.example" },
      product: { url: "https://lumen.example/orbit" },
    });
  });

  it("never ties a code host's repository, marketplace listing or forum post to the host", async () => {
    serve({
      "https://code.example/": ["/marketplace", "/someone/orbit"],
      "https://code.example/marketplace/apps/orbit": [],
      "https://code.example/someone/orbit": [],
      "https://code.example/someone/orbit/issues/1": [],
    });

    for (const url of [
      "https://code.example/someone/orbit",
      "https://code.example/someone/orbit/issues/1",
      "https://code.example/marketplace/apps/orbit",
    ]) {
      // oxlint-disable-next-line no-await-in-loop -- One served site, read one page at a time.
      const { inspection, sites } = await tie({
        brandUrl: "https://code.example/",
        productUrls: [url],
      });

      expect(sites).toBeNull();
      expect(inspection.pages.map(({ page }) => page.url)).toStrictEqual([url]);
    }
  });

  it("never takes a tenant's site on a host for the host's homepage", async () => {
    serve({ "https://host.example/": [], "https://lumen.host.example/": [] });

    const { inspection, sites } = await tie({
      brandUrl: "https://lumen.host.example/",
      productUrls: ["https://lumen.host.example/"],
    });

    expect(sites).toBeNull();

    expect(inspection.pages.map(({ page }) => page.url)).toStrictEqual([
      "https://lumen.host.example/",
    ]);
  });

  it("ties a product site the brand's homepage links only when its page reads as the brand's own", async () => {
    serve({
      "https://lumen.example/": ["https://docs.orbit.example/x"],
      "https://orbit.example/": ["https://www.lumen.example/about"],
    });

    const judge = judgeAs({ "https://orbit.example/": "makesThisProduct" });

    await expect(tie({ brandUrl: "https://lumen.example/", judge })).resolves.toMatchObject({
      sites: { brand: { domain: "lumen.example" }, product: { domain: "orbit.example" } },
    });

    // A partner or customer the homepage links reads as its own company's site.
    await expect(tie({ brandUrl: "https://lumen.example/" })).resolves.toMatchObject({
      sites: null,
    });
  });

  it("refuses a third party whose homepage links a real product that never links back", async () => {
    serve({
      "https://copycat.example/": ["https://orbit.example/"],
      "https://orbit.example/": ["https://lumen.example/"],
    });

    await expect(tie({ brandUrl: "https://copycat.example/" })).resolves.toMatchObject({
      sites: null,
    });
  });

  it("refuses a third-party site that links to a brand that never links back", async () => {
    serve({
      "https://copycat.example/": ["https://lumen.example/"],
      "https://lumen.example/": ["/careers", "/products/orbit-notes"],
      "https://lumen.example/products/orbit-notes": ["https://orbit.example/"],
    });

    const { sites } = await tie({
      brandUrl: "https://lumen.example/",
      judge: () => "makesThisProduct",
      productUrls: ["https://copycat.example/"],
    });

    expect(sites).toBeNull();
  });

  it("prefers the brand's own named domain over another of its sites search found", async () => {
    const judge = judgeAs({ "https://orbit.example/": "makesThisProduct" });

    serve({
      "https://about.lumen/": ["https://orbit.example/"],
      "https://lumen.example/": ["https://orbit.example/"],
      "https://orbit.example/": ["https://about.lumen/", "https://policies.lumen.example/privacy"],
    });

    await expect(tie({ brandUrl: "https://about.lumen/", judge })).resolves.toMatchObject({
      sites: { brand: { domain: "lumen.example" } },
    });
  });

  it("ties through the brand's product list even when its homepage links the product too", async () => {
    serve({
      "https://lumen.example/": ["/products", "https://orbit.example/"],
      "https://lumen.example/products": {
        links: [{ name: "Orbit Notes", url: "https://orbit.example/" }],
      },
      "https://orbit.example/": ["https://lumen.example/privacy"],
    });

    const tied = await tie({
      brandUrl: "https://lumen.example/",
      judge: judgeAs({ "https://lumen.example/products": "ownProducts" }),
      makerUrls: ["https://lumen.example/products"],
    });

    expect(tied.sites).toMatchObject({ brand: { domain: "lumen.example" } });
  });

  it("ties a product the brand's own product list links under its name", async () => {
    serve({
      "https://lumen.example/": ["/products"],
      "https://lumen.example/products": {
        links: [{ name: "Orbit Notes", url: "https://orbit.example/?ref=products" }],
      },
      "https://orbit.example/": ["https://lumen.example/privacy"],
    });

    const tied = await tie({
      brandUrl: "https://lumen.example/",
      judge: judgeAs({ "https://lumen.example/products": "ownProducts" }),
      makerUrls: ["https://lumen.example/products"],
    });

    expect(tied.sites).toMatchObject({ brand: { domain: "lumen.example" } });
  });

  it("refuses a partner directory, a mixed catalog or another company's catalog", async () => {
    serve({
      "https://lumen.example/": ["/partners"],
      "https://lumen.example/partners": {
        links: [{ name: "Orbit Notes", url: "https://orbit.example/" }],
      },
      "https://orbit.example/": ["https://lumen.example/partners"],
    });

    await expect(
      tie({ brandUrl: "https://lumen.example/", makerUrls: ["https://lumen.example/partners"] }),
    ).resolves.toMatchObject({ sites: null });
  });

  it("ties a product through the brand's page about it and a list that names it", async () => {
    serve({
      "https://lumen.example/": ["/frameworks/orbit-notes", "/oss"],
      "https://lumen.example/frameworks/orbit-notes": { title: "Orbit Notes on Lumen" },
      "https://lumen.example/oss": {
        links: [{ name: "Orbit Notes website", url: "https://orbit.example/" }],
      },
      "https://orbit.example/": ["https://lumen.example/oss"],
    });

    const judged = judgeAs({
      "https://lumen.example/frameworks/orbit-notes": "makesThisProduct",
      "https://orbit.example/": "makesThisProduct",
    });

    const tied = await tie({ brandUrl: "https://lumen.example/", judge: judged });

    expect(tied.sites).toMatchObject({
      brand: { domain: "lumen.example", evidence: "https://lumen.example/frameworks/orbit-notes" },
    });

    expect(
      isOfficialPage({ sites: tied.sites!, url: "https://lumen.example/frameworks/orbit-notes" }),
    ).toBe(true);

    await expect(tie({ brandUrl: "https://lumen.example/" })).resolves.toMatchObject({
      sites: null,
    });
  });

  it("ties through a homepage link that lands on the brand's catalog on another of its domains", async () => {
    serve({
      "https://about.lumen/intl/products": {
        links: [{ name: "Orbit Notes", url: "https://orbit.example/" }],
      },
      "https://lumen.example/": ["https://www.lumen.example.br/intl/about/products"],
      "https://orbit.example/": ["https://policies.lumen.example/privacy"],
      "https://www.lumen.example.br/intl/about/products": {
        redirect: "https://about.lumen/intl/products",
      },
    });

    const tied = await tie({
      brandUrl: "https://about.lumen/",
      judge: judgeAs({ "https://about.lumen/intl/products": "ownProducts" }),
      makerUrls: ["https://about.lumen/products/"],
      officialDomains: ["lumen.example"],
    });

    expect(tied.sites).toMatchObject({ brand: { domain: "lumen.example" } });
  });

  it("reads every link of a homepage with only a few, to find the brand's product list", async () => {
    serve({
      "https://about.lumen/intl/everything": {
        links: [{ name: "Orbit Notes", url: "https://orbit.example/" }],
      },
      "https://lumen.example.br/intl/everything": {
        redirect: "https://about.lumen/intl/everything",
      },
      "https://lumen.example/": ["/search", "https://lumen.example.br/intl/everything"],
      "https://orbit.example/": ["https://policies.lumen.example/privacy"],
    });

    const tied = await tie({
      brandUrl: "https://lumen.example/",
      judge: judgeAs({ "https://about.lumen/intl/everything": "ownProducts" }),
    });

    expect(tied.sites).toMatchObject({ brand: { domain: "lumen.example" } });
  });

  it("asks the judgment about the brand a catalog was reached from, so a partner's catalog isn't the brand's", async () => {
    serve({
      "https://lumen.example/": ["/products/partner"],
      "https://lumen.example/products/partner": { redirect: "https://partner.example/products" },
      "https://orbit.example/": ["https://lumen.example/"],
      "https://partner.example/products": {
        links: [{ name: "Orbit Notes", url: "https://orbit.example/" }],
      },
    });

    const { inspection } = await tie({
      brandUrl: "https://lumen.example/",
      makerUrls: ["https://lumen.example/products"],
    });

    expect(inspection.pages).toStrictEqual(
      expect.arrayContaining([
        expect.objectContaining({
          brand: expect.objectContaining({ domain: "lumen.example" }),
          page: expect.objectContaining({ url: "https://partner.example/products" }),
        }),
      ]),
    );
  });

  it("ties a product whose brand moved to another domain, judged on the domain it moved to", async () => {
    serve({
      "https://notes.example/": { redirect: "https://www.orbit.example/" },
      "https://orbit.example/": { redirect: "https://www.orbit.example/" },
      "https://orbit.example/product": [],
      "https://www.orbit.example/": [],
    });

    const tied = await tie({
      brandUrl: "https://notes.example/",
      judge: judgeAs({ "https://orbit.example/product": "makesThisProduct" }),
      productUrls: ["https://orbit.example/product"],
    });

    expect(tied.sites).toMatchObject({ brand: { domain: "orbit.example" } });
  });

  it("never makes a code host a brand through a parked domain that redirects to it", async () => {
    serve({
      "https://code.example/": [],
      "https://code.example/someone/orbit": [],
      "https://parked.example/": { redirect: "https://code.example/" },
    });

    const { sites } = await tie({
      brandUrl: "https://parked.example/",
      productUrls: ["https://code.example/someone/orbit"],
    });

    expect(sites).toBeNull();
  });

  it("ties a maker's answering page when its homepage and product page refuse us", async () => {
    serve({
      "https://developer.lumen.example/orbit-api": [],
      "https://help.lumen.example/orbit": { shell: true },
      "https://lumen.example/": "refused",
      "https://www.lumen.example/products/orbit": "refused",
    });

    const tied = await tie({
      brandUrl: "https://lumen.example/",
      judge: judgeAs({ "https://developer.lumen.example/orbit-api": "makesThisProduct" }),
      makerUrls: ["https://help.lumen.example/orbit", "https://developer.lumen.example/orbit-api"],
      productUrls: ["https://www.lumen.example/products/orbit"],
    });

    expect(tied.sites).toMatchObject({
      brand: {
        domain: "lumen.example",
        evidence: null,
        iconUrl: null,
        url: "https://lumen.example/",
      },
      product: { url: "https://developer.lumen.example/orbit-api" },
    });

    expect(tied.inspection.unreachable).toStrictEqual(
      expect.arrayContaining(["lumen.example", "https://help.lumen.example/orbit"]),
    );
  });

  it("never takes a maker page as the product's page when the product's own page answers", async () => {
    serve({
      "https://lumen.example/": [],
      "https://lumen.example/open-source/orbit": [],
      "https://orbit.example/": [],
    });

    const { sites } = await tie({
      brandUrl: "https://lumen.example/",
      judge: () => "makesThisProduct",
      makerUrls: ["https://lumen.example/open-source/orbit"],
    });

    expect(sites).toBeNull();
  });

  it("ties a maker's page on another of its own domains when its main site refuses us", async () => {
    serve({
      "https://lumen-example.jp/": [],
      "https://lumen-example.jp/products/orbit": [],
      "https://lumen.example/": "refused",
      "https://www.lumen.example/orbit": "refused",
    });

    const tied = await tie({
      brandUrl: "https://lumen.example/",
      judge: judgeAs({ "https://lumen-example.jp/products/orbit": "makesThisProduct" }),
      productUrls: ["https://www.lumen.example/orbit", "https://lumen-example.jp/products/orbit"],
    });

    expect(tied.sites).toMatchObject({ brand: { domain: "lumen-example.jp" } });
  });

  it("never ties a page served over plain HTTP", async () => {
    vi.mocked(fetch).mockImplementation(async (input) =>
      requestedUrl(input).startsWith("https:")
        ? Promise.reject(new TypeError("fetch failed"))
        : new PageResponse(`<html><body>${TEXT}</body></html>`, {
            headers: { "content-type": "text/html" },
          }),
    );

    await expect(
      tie({ brandUrl: "http://orbit.example/", productUrls: ["http://orbit.example/"] }),
    ).resolves.toMatchObject({ sites: null });
  });

  it("ties a repository on a code host that the brand links to", async () => {
    serve({
      "https://code.example/lumen/orbit": ["https://lumen.example/"],
      "https://lumen.example/": ["https://code.example/lumen/orbit"],
    });

    await expect(
      tie({
        brandUrl: "https://lumen.example/",
        judge: judgeAs({ "https://code.example/lumen/orbit": "makesThisProduct" }),
        productUrls: ["https://code.example/lumen/orbit"],
      }),
    ).resolves.toMatchObject({ sites: { product: { url: "https://code.example/lumen/orbit" } } });
  });

  it("refuses a repository on a code host when the brand links only another one there", async () => {
    serve({
      "https://code.example/lumen/orbit": ["https://lumen.example/"],
      "https://lumen.example/": ["https://code.example/lumen/beam"],
    });

    await expect(
      tie({
        brandUrl: "https://lumen.example/",
        productUrls: ["https://code.example/lumen/orbit"],
      }),
    ).resolves.toMatchObject({ sites: null });
  });
});

describe(readJudgedPage, () => {
  it("judges a PDF manual or release notes by its address, so official ones aren't dropped", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new PageResponse("%PDF-1.7", { headers: { "content-type": "application/pdf" } }),
    );

    await expect(
      readJudgedPage("https://files.lumen.example/whats-new/Orbit%20Notes%205.pdf"),
    ).resolves.toStrictEqual({
      description: "",
      title: "Orbit Notes 5.pdf",
      topHeading: "",
      url: "https://files.lumen.example/whats-new/Orbit%20Notes%205.pdf",
    });
  });

  it("reads a PDF whose address has a malformed escape", async () => {
    vi.mocked(fetch).mockResolvedValue(
      new PageResponse("%PDF-1.7", { headers: { "content-type": "application/pdf" } }),
    );

    await expect(
      readJudgedPage(
        "https://files.lumen.example/%E3%83%9E%E3%83%8B%E3%83%A5%E3%82%A2%E3%83%AB%E0%A4.pdf",
      ),
    ).resolves.toMatchObject({ title: "マニュアル\uFFFD.pdf" });
  });
});

describe(needsOwnerJudgment, () => {
  const sites: ProductSites = {
    brand: {
      domain: "lumen.example",
      evidence: null,
      iconUrl: null,
      url: "https://lumen.example/",
    },
    product: { domain: "orbit.example", imageUrl: null, links: [], url: "https://orbit.example/" },
  };

  it("judges a page on the brand's domain or the product's own site, where a forum post can sit", () => {
    expect(needsOwnerJudgment({ sites, url: "https://forums.lumen.example/t/orbit-5" })).toBe(true);
    expect(needsOwnerJudgment({ sites, url: "https://lumen.example/orbit/releases" })).toBe(true);
    expect(needsOwnerJudgment({ sites, url: "https://forums.orbit.example/t/orbit-5" })).toBe(true);
    expect(needsOwnerJudgment({ sites, url: "https://orbit.example/" })).toBe(false);

    expect(needsOwnerJudgment({ sites, url: "https://code.example/lumen/orbit/releases" })).toBe(
      false,
    );
  });
});

describe(isOfficialPage, () => {
  const sites: ProductSites = {
    brand: {
      domain: "lumen.example",
      evidence: null,
      iconUrl: null,
      url: "https://lumen.example/",
    },
    product: {
      domain: "orbit.example",
      imageUrl: null,
      links: ["https://code.example/lumen/orbit", "https://code.example/"],
      url: "https://orbit.example/",
    },
  };

  it("accepts pages on the brand's or the product's domain", () => {
    expect(isOfficialPage({ sites, url: "https://blog.lumen.example/orbit-5" })).toBe(true);
    expect(isOfficialPage({ sites, url: "https://docs.orbit.example/" })).toBe(true);
  });

  it("accepts only what a linked repository's maker publishes: the repository, its releases and tags", () => {
    const repository = "https://code.example/lumen/orbit";

    expect(isOfficialPage({ sites, url: repository })).toBe(true);
    expect(isOfficialPage({ sites, url: `${repository}/releases/tag/v5.0.1` })).toBe(true);
    expect(isOfficialPage({ sites, url: `${repository}/tags` })).toBe(true);
    expect(isOfficialPage({ sites, url: `${repository}/-/releases` })).toBe(true);
    expect(isOfficialPage({ sites, url: `${repository}/issues/1234` })).toBe(false);
    expect(isOfficialPage({ sites, url: `${repository}/discussions/7` })).toBe(false);
    expect(isOfficialPage({ sites, url: `${repository}/pull/12` })).toBe(false);
    expect(isOfficialPage({ sites, url: `${repository}/wiki/Releases` })).toBe(false);
  });

  it.each(["issues/123"])(
    "refuses a %s page even when the product page links straight to it",
    (path) => {
      const link = `https://code.example/lumen/orbit/${path}`;
      const linked = { ...sites, product: { ...sites.product, links: [link] } };

      expect(isOfficialPage({ sites: linked, url: link })).toBe(false);
    },
  );

  it("accepts a release under a stored releases page", () => {
    const stored = {
      ...sites,
      product: { ...sites.product, links: [`${sites.product.links[0]}/releases`] },
    };

    expect(
      isOfficialPage({ sites: stored, url: "https://code.example/lumen/orbit/releases/tag/v5" }),
    ).toBe(true);
  });

  it("keeps a product page on a code host from making the rest of that host official", () => {
    const hosted: ProductSites = {
      ...sites,
      product: {
        ...sites.product,
        domain: "code.example",
        links: [],
        url: "https://code.example/lumen/orbit",
      },
    };

    const official = (url: string) => isOfficialPage({ sites: hosted, url });

    expect(official("https://code.example/lumen/orbit/releases")).toBe(true);
    expect(official("https://code.example/lumen/orbit/issues/1")).toBe(false);
    expect(official("https://code.example/copycat/orbit/releases")).toBe(false);
  });

  it("refuses other sites, a sibling path and a site's root link", () => {
    expect(isOfficialPage({ sites, url: "https://reviews.example/orbit" })).toBe(false);
    expect(isOfficialPage({ sites, url: "https://code.example/lumen/orbit-fork" })).toBe(false);
    expect(isOfficialPage({ sites, url: "https://code.example/someone/else" })).toBe(false);
  });
});
