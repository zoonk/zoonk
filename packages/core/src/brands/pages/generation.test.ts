import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { revalidateTag } from "next/cache";
import { Response as PageResponse, fetch } from "undici";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { BRAND_LIST_CACHE_TAG } from "../../cache/tags";
import { getSitePage } from "../sites/get-site";
import { type Save, assessPage, beginPage, publishWords } from "./generation";
import { removeBrandPage, setBrandLanguage } from "./manage";
import { readBrandSite } from "./read-brand-site";
import { requestBrandPage } from "./request-page";

vi.mock("@zoonk/ai/tasks/brands/brand-site-kind", () => ({
  judgeBrandSite: vi.fn(async ({ pages }: { pages: string }) => ({ kind: pages, language: "pt" })),
}));

vi.mock("./start-pages", () => ({ startPages: vi.fn() }));

vi.mock("../../staff/staff-write-approval", () => ({
  approveStaffWrite: vi.fn(async () => ({ status: "ready" })),
}));

async function page(): Promise<Save> {
  const domain = `fern${randomUUID()}.com`;
  const request = await requestBrandPage({ locale: "en", website: domain });

  if (request.status !== "accepted" || !request.job) {
    throw new Error("Not admitted");
  }

  const { organizationId } = request.job;
  const runId = randomUUID();
  await prisma.brandSite.update({ data: { runId }, where: { organizationId } });

  return {
    kind: "business",
    language: "pt",
    organizationId,
    page: {
      customersKnow: "They speak on a podcast.",
      example: "gravar uma entrevista à distância",
      lessons: [],
      name: "Fern",
      problems: ["Gravar um podcast"],
      products: [
        {
          customersKnow: "They have a microphone.",
          line: "Grave seu podcast.",
          name: "Fern Studio",
          uses: ["Gravar"],
        },
      ],
      question: "O que você quer gravar?",
    },
    provenance: { generatedAt: new Date(), model: "test", promptVersion: "one", runId },
    runId,
    site: {
      domain,
      iconUrl: null,
      pages: "business",
      siteName: null,
      themeColor: null,
      url: `https://${domain}/`,
    },
    translation: false,
  };
}

describe("Making a company page", () => {
  it("publishes the words in the site's language, reuses evidence for other languages and keeps the company's edits", async () => {
    const first = await page();
    const { organizationId } = first;

    await expect(assessPage({ ...first, language: "en" })).resolves.toMatchObject({
      language: "pt",
    });

    await publishWords(first);

    await expect(getSitePage(first)).resolves.toMatchObject({
      example: first.page.example,
      piece: null,
      question: first.page.question,
      starters: [{ title: first.page.problems[0] }],
    });

    const owner = await userFixture();
    await signInAs(owner);
    await prisma.member.create({ data: { organizationId, role: "owner", userId: owner.id } });
    await prisma.brandSite.update({ data: { claimedAt: new Date() }, where: { organizationId } });
    const next = { language: "en", organizationId, runId: randomUUID() };

    await expect(
      setBrandLanguage({ language: "en", on: true, organizationId }),
    ).resolves.toMatchObject({ jobs: [{ language: "en", organizationId }] });

    await expect(beginPage(next)).resolves.toMatchObject({
      site: { pages: "business" },
      translation: true,
    });

    const translated = {
      ...first,
      ...next,
      page: {
        ...first.page,
        products: first.page.products.map((product) => ({
          ...product,
          customersKnow: "They run a studio.",
        })),
        question: "What would you like to record?",
      },
      translation: true,
    };

    await publishWords(translated);

    // One fact a product, whatever language its page is written in next.
    await expect(prisma.product.findMany({ where: { organizationId } })).resolves.toMatchObject([
      { customersKnow: "They speak on a podcast. They have a microphone." },
    ]);

    await prisma.brandPage.updateMany({
      data: { editedAt: new Date(), question: "Edited" },
      where: { language: "en", organizationId },
    });

    await expect(publishWords(translated)).resolves.toBeNull();
    await expect(getSitePage(next)).resolves.toMatchObject({ question: "Edited" });

    await setBrandLanguage({ language: "en", on: false, organizationId });

    await expect(getSitePage(next)).resolves.toBeNull();
    await expect(getSitePage(first)).resolves.toMatchObject({ question: first.page.question });
  });

  it("stops at proof for a person, rejects a scam and never resurrects a page during takedown", async () => {
    const [person, scam, removed] = await Promise.all([page(), page(), page()]);
    await assessPage({ ...person, site: { ...person.site, pages: "person" } });
    await assessPage({ ...scam, site: { ...scam.site, pages: "deceptive" } });
    await removeBrandPage(removed);

    expect(revalidateTag).toHaveBeenCalledWith(BRAND_LIST_CACHE_TAG, { expire: 0 });

    await expect(
      prisma.brandSite.findUnique({ where: { organizationId: person.organizationId } }),
    ).resolves.toMatchObject({ state: "needsProof" });

    await expect(
      prisma.brandSite.findUnique({ where: { organizationId: scam.organizationId } }),
    ).resolves.toMatchObject({ state: "refused" });

    await expect(publishWords(removed)).resolves.toBeNull();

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
