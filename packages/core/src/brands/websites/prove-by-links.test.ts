import { randomUUID } from "node:crypto";
import { db, eq, foundRow, tables } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it, vi } from "vitest";
import { type PageRead, readDocumentPage } from "../documents/_utils/document-page";
import { listOwnWebsites } from "./own-websites";
import { isLinkedHelp, proveByLinks } from "./prove-by-links";

vi.mock("../documents/_utils/document-page", () => ({ readDocumentPage: vi.fn() }));

/** The front page at `front` has one link. Any other page of it isn't there. */
function linkFrom(front: string, link: string) {
  const page = { contentHash: "", mimeType: "text/html", text: "Help", title: "Help", url: front };
  const read: PageRead = { heading: "", links: [link], page, status: "read" };
  const gone: PageRead = { links: [], status: "notFound" };

  vi.mocked(readDocumentPage).mockImplementation(async ({ url }) => (url === front ? read : gone));
}

/** A company that connected the help center it keeps at a host for those. */
async function connected() {
  const { organization } = await brandSiteFixture();
  const { domain: ownDomain, id: organizationId } = organization;
  const url = `https://${randomUUID()}.zendesk.com/`;

  const { id: documentId } = foundRow(
    await db
      .insert(tables.brandDocuments)
      .values({ organizationId, origin: "site", title: url, url })
      .returning(),
  );

  return { documentId, organizationId, ownDomain, url };
}

async function listOwn(organizationId: string) {
  const { websites } = await listOwnWebsites(organizationId);
  return websites.map(({ id }) => id);
}

describe("a hosted help center", () => {
  it("is the company's own once each links to the other, and never on the website's word alone", async () => {
    const website = await connected();
    const { documentId, organizationId, ownDomain, url } = website;

    expect(isLinkedHelp({ linkedSites: [url], url: `${url}hc/en-us` })).toBe(true);
    expect(isLinkedHelp({ linkedSites: ["https://someone-else.zendesk.com/"], url })).toBe(false);

    linkFrom(url, "https://someone-else.example/");

    await expect(proveByLinks(website)).resolves.toBe(false);

    await expect(listOwn(organizationId)).resolves.toStrictEqual([]);

    // Asked with a page further in, where anyone can write, it still reads the front one.
    linkFrom(url, `https://www.${ownDomain ?? ""}/`);

    await expect(proveByLinks({ ...website, url: `${url}hc/community/posts/1` })).resolves.toBe(
      true,
    );

    await expect(listOwn(organizationId)).resolves.toStrictEqual([documentId]);
  });

  it("stays with a company that showed more than a link", async () => {
    const [mine, theirs] = await Promise.all([connected(), connected()]);

    await db
      .update(tables.brandDocuments)
      .set({
        proof: "tag",
        provedAt: new Date(),
        provedDomain: new URL(mine.url).host,
        url: mine.url,
      })
      .where(eq(tables.brandDocuments.id, theirs.documentId));

    linkFrom(mine.url, `https://${mine.ownDomain ?? ""}/`);

    await expect(proveByLinks(mine)).resolves.toBe(false);
  });
});
