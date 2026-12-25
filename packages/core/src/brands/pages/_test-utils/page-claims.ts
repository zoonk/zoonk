import { randomUUID } from "node:crypto";
import { resolveTxt } from "node:dns/promises";
import { type BrandSite, db, eq, tables } from "@zoonk/db";
import { expect, vi } from "vitest";
import { signInAs } from "../../../_test-utils/brand-member";
import { beginBrandClaim, finishBrandClaim } from "../claim";
import { type CompanyCorrections } from "../corrections-contract";
import { requestBrandPage } from "../request-page";

/** A page two people asked for by typing one website, which nobody has shown to be theirs. */
export async function typedPage({
  name = "elm",
  rest = randomUUID().replaceAll("-", ""),
  state = "ready",
}: { name?: string; rest?: string; state?: BrandSite["state"] } = {}) {
  const slug = name + rest;
  const domain = `${slug}.com`;

  const [one, two] = await Promise.all([
    requestBrandPage({ locale: "en", website: domain }),
    requestBrandPage({ locale: "pt", website: `https://www.${domain}/help` }),
  ]);

  expect(two).toStrictEqual(one);

  if (one.status !== "accepted" || !one.job || !one.previewKey) {
    throw new Error("Missing page");
  }

  const { organizationId } = one.job;

  await db
    .update(tables.brandSites)
    .set({ state })
    .where(eq(tables.brandSites.organizationId, organizationId));

  return { address: one.slug, domain, organizationId, previewKey: one.previewKey, slug };
}

/**
 * `user` proves the website with the record they were given, and returns what the claim answered. The
 * test mocks `node:dns/promises`.
 */
export async function proveWebsite(
  { organizationId }: { organizationId: string },
  user: Parameters<typeof signInAs>[0],
  corrections?: CompanyCorrections,
) {
  await signInAs(user);

  const input = { method: "dns" as const, organizationId };
  const proof = await beginBrandClaim(input);

  if (proof.status !== "proof") {
    throw new Error(proof.status);
  }

  vi.mocked(resolveTxt).mockResolvedValue([[proof.record.value]]);
  return finishBrandClaim({ ...input, corrections, id: proof.id, token: proof.token });
}
