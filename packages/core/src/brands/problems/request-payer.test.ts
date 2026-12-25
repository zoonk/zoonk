import { db, eq, tables } from "@zoonk/db";
import { userFixture } from "@zoonk/testing/fixtures/users";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  companyLearner,
  getBillPeriod,
  payingCompany,
  setAiPrice,
} from "../../_test-utils/company-learner";
import { settleHold } from "../billing/holds";
import { mockVisitor } from "./_test-utils/company-requests";
import { findRequestHold } from "./find-request-hold";
import { retryBrandRequest } from "./get-brand-request";
import { startBrandRequest } from "./start-brand-request";
import { failRequest } from "./understand-request";

const RESERVED = 120_000n;

async function ask({
  replacing,
  slug,
  words = "How can I collect my invoices?",
}: {
  replacing?: string;
  slug: string;
  words?: string;
}): Promise<string> {
  const started = await startBrandRequest({
    brandSlug: slug,
    input: { language: "en", replacing, words },
  });

  if (started.status !== "reading") {
    throw new Error(`Expected a request being read, got ${started.status}`);
  }

  return started.request.id;
}

describe("who pays for a request", () => {
  beforeEach(() => setAiPrice());

  afterEach(() => vi.unstubAllEnvs());

  it.each([
    { onSite: true, place: "the company's site" },
    { onSite: false, place: "zoonk.com" },
  ])("sets money aside once on $place, and again only to try again", async ({ onSite }) => {
    const { organization, organizationId } = await payingCompany();
    const { user } = await companyLearner({ lessonIds: [], organizationId });
    mockVisitor({ organizationId: onSite ? organizationId : null, user });

    const requestId = await ask({ slug: organization.slug });
    const first = await findRequestHold(requestId);
    const reserved = { reservedMicros: RESERVED };

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject(reserved);

    // Its run ends, and lets the person try again.
    await settleHold(first ?? "");
    await failRequest(requestId);

    await expect(retryBrandRequest({ requestId })).resolves.toMatchObject({ status: "start" });

    await expect(findRequestHold(requestId)).resolves.not.toBe(first);
    await expect(getBillPeriod(organizationId)).resolves.toMatchObject(reserved);
  });

  it("never moves a request to the company after it started on the person's own allowance", async () => {
    const { organization, organizationId } = await payingCompany();
    const user = await userFixture();
    mockVisitor({ user });
    const requestId = await ask({ slug: organization.slug });

    await db
      .insert(tables.brandPeople)
      .values({ consentedAt: new Date(), organizationId, userId: user.id })
      .onConflictDoUpdate({
        set: { consentedAt: new Date() },
        target: [tables.brandPeople.organizationId, tables.brandPeople.userId],
      });

    await expect(findRequestHold(requestId)).resolves.toBeNull();

    await expect(
      db.$count(tables.brandHolds, eq(tables.brandHolds.organizationId, organizationId)),
    ).resolves.toBe(0);
  });

  it("gives back what a corrected request set aside", async () => {
    const { organization, organizationId } = await payingCompany();
    const { slug } = organization;
    const { user } = await companyLearner({ lessonIds: [], organizationId });
    mockVisitor({ organizationId, user });

    const requestId = await ask({ slug });
    await ask({ replacing: requestId, slug, words: "How can I send a reminder?" });

    await expect(getBillPeriod(organizationId)).resolves.toMatchObject({
      reservedMicros: RESERVED,
    });
  });
});
