import { randomUUID } from "node:crypto";
import { translateBrandPage } from "@zoonk/ai/tasks/brands/translate-brand-page";
import { db, eq, matching, tables } from "@zoonk/db";
import { brandTopicFixture } from "@zoonk/testing/fixtures/products";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { revalidateTag } from "next/cache";
import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { generatedProvenance } from "../../_test-utils/generated-provenance";
import { BRAND_LIST_CACHE_TAG } from "../../cache/tags";
import { getSitePage } from "../sites/get-site";
import { listSiteProducts } from "../sites/site-content";
import { saveFoundCompany } from "./found-company";
import { assessPage, beginPage } from "./generation";
import { removeBrandPage, setBrandLanguage } from "./manage";
import { readBrandSite } from "./read-brand-site";
import { requestBrandPage } from "./request-page";
import { publishTranslatedPage, translatePage } from "./translate-page";

vi.mock("@zoonk/ai/tasks/brands/brand-site-kind", () => ({
  judgeBrandSite: vi.fn(async ({ pages }: { pages: string }) => ({ kind: pages, language: "pt" })),
}));

vi.mock("./start-pages", () => ({ startPages: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready" })),
}));

type Found = Parameters<typeof saveFoundCompany>[0];

/** A website staff asked for before its company did, as we read it. */
async function page(): Promise<Found> {
  const domain = `fern${randomUUID()}.com`;
  const request = await requestBrandPage({ locale: "en", website: domain });

  if (request.status !== "accepted" || !request.job) {
    throw new Error("Not admitted");
  }

  const { organizationId } = request.job;
  const runId = randomUUID();

  await db
    .update(tables.brandSites)
    .set({ prospectedAt: new Date(), runId })
    .where(eq(tables.brandSites.organizationId, organizationId));

  return {
    company: { line: "Gravação de podcasts pelo navegador.", name: "Fern" },
    kind: "business",
    language: "pt",
    organizationId,
    products: [
      { customersKnow: "They have a microphone.", line: "Grave seu podcast.", name: "Fern Studio" },
    ],
    provenance: generatedProvenance({ generatedAt: new Date(), runId }),
    runId,
    site: {
      domain,
      linked: [],
      links: ["https://x.com/fernstudio"],
      pages: "business",
      siteName: null,
      url: `https://${domain}/`,
    },
  };
}

describe("Making a company page", () => {
  it("puts the page up in its website's words, and translates only those", async () => {
    const first = await page();
    const { organizationId } = first;

    await expect(assessPage({ ...first, language: "en" })).resolves.toMatchObject({
      language: "pt",
    });

    await expect(saveFoundCompany(first)).resolves.toBe(true);
    // The step that ran again after its page committed.
    await expect(saveFoundCompany(first)).resolves.toBe(true);

    const [product] = await db.query.products.findMany({ where: { organizationId } });

    expect(product).toMatchObject({ customersKnow: "They have a microphone." });

    await expect(
      db.query.organizations.findFirst({ where: { id: organizationId } }),
    ).resolves.toMatchObject({ links: ["https://x.com/fernstudio"] });

    await expect(getSitePage(first)).resolves.toStrictEqual({ line: first.company.line });

    await expect(listSiteProducts(first)).resolves.toMatchObject([
      { id: product?.id, line: "Grave seu podcast." },
    ]);

    const topic = await brandTopicFixture({ organizationId, words: { pt: "Gravar" } });
    const owner = await userFixture();
    await signInAs(owner);
    await db.insert(tables.members).values({ organizationId, role: "owner", userId: owner.id });

    await db
      .update(tables.brandSites)
      .set({ claimedAt: new Date() })
      .where(eq(tables.brandSites.organizationId, organizationId));

    const next = { language: "en", organizationId, runId: randomUUID() };

    await expect(translatePage(next)).resolves.toBeNull();

    await expect(
      setBrandLanguage({ language: "en", on: true, organizationId }),
    ).resolves.toMatchObject({ jobs: [{ language: "en", organizationId }] });

    await expect(beginPage(next)).resolves.toBeNull();

    vi.mocked(translateBrandPage).mockImplementation(
      async ({ lines }) =>
        ({
          data: { lines: lines.map(({ text }) => `EN ${text}`) },
          provenance: first.provenance,
        }) as unknown as Awaited<ReturnType<typeof translateBrandPage>>,
    );

    const translated = await translatePage(next);

    if (!translated) {
      throw new Error("The page wasn't translated.");
    }

    await publishTranslatedPage({ ...next, translated });

    await expect(listSiteProducts(next)).resolves.toMatchObject([
      { id: product?.id, line: "EN Grave seu podcast." },
    ]);

    await expect(getSitePage(next)).resolves.toStrictEqual({ line: `EN ${first.company.line}` });

    await expect(
      db.query.brandTopicWords.findMany({
        columns: { language: true, name: true },
        orderBy: { language: "asc" },
        where: { topicId: topic.id },
      }),
    ).resolves.toStrictEqual([
      { language: "en", name: "EN Gravar" },
      { language: "pt", name: "Gravar" },
    ]);

    await db
      .update(tables.brandPages)
      .set({ editedAt: new Date(), line: "Edited" })
      .where(matching.brandPages({ language: "en", organizationId }));

    await publishTranslatedPage({ ...next, translated });

    await expect(getSitePage(next)).resolves.toStrictEqual({ line: "Edited" });

    await setBrandLanguage({ language: "en", on: false, organizationId });

    await expect(getSitePage(next)).resolves.toBeNull();
    await expect(getSitePage(first)).resolves.not.toBeNull();
  });

  it("puts no page up for a site that names nothing anyone can buy", async () => {
    const empty = await page();

    await expect(saveFoundCompany({ ...empty, products: [] })).resolves.toBe(false);

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId: empty.organizationId } }),
    ).resolves.toMatchObject({ state: "unreadable" });
  });

  it("stops at proof for a person, rejects a scam and never resurrects a page during takedown", async () => {
    const [person, scam, removed] = await Promise.all([page(), page(), page()]);
    await assessPage({ ...person, site: { ...person.site, pages: "person" } });
    await assessPage({ ...scam, site: { ...scam.site, pages: "deceptive" } });
    await removeBrandPage(removed);

    expect(revalidateTag).toHaveBeenCalledWith(BRAND_LIST_CACHE_TAG, { expire: 0 });

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId: person.organizationId } }),
    ).resolves.toMatchObject({ state: "needsProof" });

    await expect(
      db.query.brandSites.findFirst({ where: { organizationId: scam.organizationId } }),
    ).resolves.toMatchObject({ state: "refused" });

    await expect(saveFoundCompany(removed)).resolves.toBe(false);

    await expect(
      requestBrandPage({ locale: "en", website: removed.site.domain }),
    ).resolves.toMatchObject({ status: "invalid" });
  });

  it("limits even a streaming response and stops a stalled home page at its deadline", async () => {
    const url = "https://elmpond.com/";
    vi.mocked(fetch).mockResolvedValueOnce(new PageResponse("a".repeat(2_000_001)));

    await expect(readBrandSite(url)).resolves.toMatchObject({
      reason: expect.stringContaining("limit"),
      status: "unreachable",
    });

    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementationOnce(() => AbortSignal.abort(new Error("deadline")));

    vi.mocked(fetch).mockImplementationOnce(async (_url, options) => {
      options?.signal?.throwIfAborted();
      return new PageResponse("unreachable");
    });

    await expect(readBrandSite(url)).resolves.toMatchObject({
      reason: "deadline",
      status: "unreachable",
    });

    expect(timeout).toHaveBeenCalledWith(6000);

    timeout.mockRestore();
  });
});
