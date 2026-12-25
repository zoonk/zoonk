import "server-only";
import { type BrandClaimProof, type TransactionClient, prisma } from "@zoonk/db";
import { isUuid } from "@zoonk/utils/uuid";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { oweFollowUps } from "../../follow-ups/owe-follow-ups";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { toRegistrableDomain } from "../../library/products/registrable-domain";
import { type BrandRefusal, getBrandActor } from "../_utils/brand-actor";
import { lockNames } from "../pages/address";
import { checkProof, mailClaimCode, saveProof, toProofIdentifier } from "../pages/claim-proof";
import { eligibleAddress } from "../pages/company-email";
import { proofInstructions } from "../pages/proofs";
import { sitePageTags } from "../sites/get-site";
import { takeBackDomain } from "./drop-proofs";

export type WebsiteProof = {
  documentId: string;
  /** For the `email` method, an address at the website's own domain. */
  email?: string;
  method: BrandClaimProof;
  organizationId?: string;
};

/** Another company runs this domain's page, or showed more than a mailbox or a link there. */
export async function isRunByAnother(
  { domain, organizationId }: { domain: string; organizationId: string },
  db: TransactionClient = prisma,
): Promise<boolean> {
  const [page, website] = await Promise.all([
    db.organization.findFirst({
      select: { id: true },
      where: {
        brandSite: { claimedAt: { not: null }, removedAt: null },
        domain,
        id: { not: organizationId },
      },
    }),
    db.brandDocument.findFirst({
      select: { id: true },
      where: {
        organizationId: { not: organizationId },
        proof: { notIn: ["email", "link"] },
        provedDomain: domain,
      },
    }),
  ]);

  return page !== null || website !== null;
}

/** The website, while it still has to be shown to be the company's. */
async function findContext({ documentId, email: typed, method, organizationId }: WebsiteProof) {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const website = isUuid(documentId)
    ? await prisma.brandDocument.findFirst({
        include: { organization: { select: { domain: true } } },
        where: {
          archivedAt: null,
          audience: "public",
          id: documentId,
          organizationId: actor.organizationId,
          origin: "site",
          provedDomain: null,
        },
      })
    : null;

  const domain = website?.url ? toRegistrableDomain(website.url) : null;

  if (!website || !domain || domain === website.organization.domain) {
    return { status: "notFound" } as const;
  }

  const email = method === "email" ? (typed?.trim().toLowerCase() ?? "") : "";

  if (method === "email" && !eligibleAddress({ domain, email })) {
    return { status: "address" } as const;
  }

  if (method === "email" && (await isRunByAnother({ domain, ...actor }))) {
    return { status: "hasOwner" } as const;
  }

  return {
    actor,
    domain,
    email,
    identifier: toProofIdentifier({
      method,
      userId: actor.userId,
      what: ["website", website.id, domain, email],
    }),
    organizationId: actor.organizationId,
    status: "ready",
    userId: actor.userId,
    websiteId: website.id,
  } as const;
}

type Refusal =
  | BrandRefusal
  /** `address` isn't a person's own at the website's domain; `hasOwner` takes proof on the website. */
  | { status: "address" | "hasOwner" | "limited" | "mailLimited" };

/** A code by email, or what to put on the website or its DNS. */
export async function beginWebsiteProof(
  input: WebsiteProof,
): Promise<
  | Refusal
  | { expiresAt: Date; id: string; status: "sent" }
  | {
      expiresAt: Date;
      id: string;
      record: ReturnType<typeof proofInstructions>;
      status: "proof";
      token: string;
    }
> {
  const context = await findContext(input);

  if (context.status !== "ready") {
    return context;
  }

  const { domain, email } = context;
  const { method } = input;
  const proof = await saveProof({ context, method });

  if (proof.status !== "saved") {
    return proof;
  }

  const { expiresAt, id, token } = proof;

  if (method === "email") {
    await mailClaimCode({ code: token, domain, email, proves: "website", signsIn: false });
    return { expiresAt, id, status: "sent" };
  }

  return {
    expiresAt,
    id,
    record: proofInstructions({ domain, method, token }),
    status: "proof",
    token,
  };
}

/** The website counts as the company's from here, and what it offers is looked for at once. */
export async function finishWebsiteProof(
  input: WebsiteProof & { id: string; token: string },
): Promise<Refusal | { status: "expired" | "pending" | "proved" | "refused" }> {
  const context = await findContext(input);

  if (context.status !== "ready") {
    return context;
  }

  const { domain, identifier, organizationId, userId, websiteId } = context;
  const { id, method, token } = input;
  const checked = await checkProof({ context, id, method, token });

  if (checked !== "proved") {
    return { status: checked };
  }

  const result = await prisma.$transaction(async (tx) => {
    await lockNames(tx);
    await lockBrandProducts(tx, organizationId);

    const { count: used } = await tx.verification.deleteMany({
      where: { expiresAt: { gt: new Date() }, id, identifier },
    });

    if (used === 0) {
      return { status: "expired" as const };
    }

    if (method === "email" && (await isRunByAnother({ domain, organizationId }, tx))) {
      return { status: "hasOwner" as const };
    }

    const { count } = await tx.brandDocument.updateMany({
      data: {
        proof: method,
        provedAt: new Date(),
        provedDomain: domain,
        // A reading still going on began before it was theirs, so it no longer holds the website.
        runId: null,
        state: "owed",
      },
      where: { archivedAt: null, id: websiteId, organizationId, provedDomain: null },
    });

    if (count === 0) {
      return { status: "notFound" as const };
    }

    await oweFollowUps({
      db: tx,
      followUps: [{ input: { documentId: websiteId }, kind: "readBrandDocument" }],
      userId,
    });

    const retaken = method === "email" ? [] : await takeBackDomain(tx, { domain, organizationId });
    return { retaken, status: "proved" as const };
  });

  if (result.status !== "proved") {
    return result;
  }

  revalidateCourseContent(
    [organizationId, ...result.retaken].flatMap((company) => sitePageTags(company)),
  );

  return { status: "proved" };
}
