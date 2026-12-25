import { db, foundRow } from "@zoonk/db";
import { brandSiteFixture } from "@zoonk/testing/fixtures/brands";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { headers } from "next/headers";
import { describe, expect, it, vi } from "vitest";
import { signInAs } from "../../_test-utils/brand-member";
import { PREVIEW_COOKIE } from "../sites/request";
import { describeBrandPage } from "./describe-page";

const words = "We fix bikes and rent them by the day";

function visit({ previewKey, slug }: { previewKey?: string; slug: string }) {
  vi.mocked(headers).mockResolvedValue(
    new Headers({
      host: `${slug}.zoonk.app`,
      ...(previewKey ? { cookie: `${PREVIEW_COOKIE}=${previewKey}` } : {}),
    }),
  );
}

async function readState(organizationId: string) {
  const site = foundRow(await db.query.brandSites.findFirst({ where: { organizationId } }));
  return site.state;
}

describe(describeBrandPage, () => {
  it("lets nobody but the company's proven team write its page for it", async () => {
    const [unclaimed, claimed, stranger] = await Promise.all([
      brandSiteFixture({ site: { claimedAt: null, state: "unreadable" } }),
      brandSiteFixture({ site: { state: "unreadable" } }),
      userFixture(),
    ]);

    await signInAs(stranger);
    visit({ previewKey: unclaimed.site.previewKey, slug: unclaimed.organization.slug });

    await expect(describeBrandPage({ sourceIds: [], words })).resolves.toStrictEqual({
      status: "notFound",
    });

    visit({ slug: claimed.organization.slug });

    await expect(describeBrandPage({ sourceIds: [], words })).resolves.toStrictEqual({
      status: "notFound",
    });

    await expect(readState(unclaimed.organization.id)).resolves.toBe("unreadable");
    await expect(readState(claimed.organization.id)).resolves.toBe("unreadable");
  });

  it("starts one page from the owner's words however often they send them", async () => {
    const { organization, owner } = await brandSiteFixture({ site: { state: "unreadable" } });
    const organizationId = organization.id;

    await signInAs(owner);
    visit({ slug: organization.slug });

    const sent = await Promise.all([
      describeBrandPage({ sourceIds: [], words }),
      describeBrandPage({ sourceIds: [], words }),
    ]);

    expect(sent.map((result) => result.status).toSorted()).toStrictEqual(["accepted", "notFound"]);
    await expect(readState(organizationId)).resolves.toBe("reading");

    await expect(
      db.query.sources
        .findFirst({ where: { identityKey: `brand-site:${organizationId}` } })
        .then(foundRow),
    ).resolves.toMatchObject({ extractedText: words });
  });
});
