import { randomUUID } from "node:crypto";
import { prisma } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { describe, expect, it } from "vitest";
import { listOwnWebsites } from "./own-websites";
import { isLinkedHelp, proveByLinks } from "./prove-by-links";

/** A company that connected the help center it keeps at a host for those. */
async function connected() {
  const { organization } = await brandSiteFixture();
  const { domain: ownDomain, id: organizationId } = organization;
  const url = `https://${randomUUID()}.zendesk.com/`;

  const { id: documentId } = await prisma.brandDocument.create({
    data: { organizationId, origin: "site", title: url, url },
  });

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

    await expect(
      proveByLinks({ ...website, links: ["https://someone-else.example/"] }),
    ).resolves.toBe(false);

    await expect(listOwn(organizationId)).resolves.toStrictEqual([]);

    await expect(
      proveByLinks({ ...website, links: [`https://www.${ownDomain ?? ""}/`] }),
    ).resolves.toBe(true);

    await expect(listOwn(organizationId)).resolves.toStrictEqual([documentId]);
  });

  it("stays with a company that showed more than a link", async () => {
    const [mine, theirs] = await Promise.all([connected(), connected()]);

    await prisma.brandDocument.update({
      data: {
        proof: "tag",
        provedAt: new Date(),
        provedDomain: new URL(mine.url).host,
        url: mine.url,
      },
      where: { id: theirs.documentId },
    });

    await expect(
      proveByLinks({ ...mine, links: [`https://${mine.ownDomain ?? ""}/`] }),
    ).resolves.toBe(false);
  });
});
