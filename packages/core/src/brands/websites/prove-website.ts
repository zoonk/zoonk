import "server-only";
import { type BrandClaimProof, type TransactionClient, db, matching, tables } from "@zoonk/db";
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
  client: TransactionClient = db,
): Promise<boolean> {
  const [page, website] = await Promise.all([
    client.query.organizations.findFirst({
      columns: { id: true },
      where: {
        brandSite: { claimedAt: { isNotNull: true }, removedAt: { isNull: true } },
        domain,
        id: { ne: organizationId },
      },
    }),
    client.query.brandDocuments.findFirst({
      columns: { id: true },
      where: {
        organizationId: { ne: organizationId },
        proof: { notIn: ["email", "link"] },
        provedDomain: domain,
      },
    }),
  ]);

  return Boolean(page ?? website);
}

/** The website, while it still has to be shown to be the company's. */
async function findContext({ documentId, email: typed, method, organizationId }: WebsiteProof) {
  const actor = await getBrandActor({ organizationId, role: "admin" });

  if (actor.status !== "ready") {
    return actor;
  }

  const website = isUuid(documentId)
    ? await db.query.brandDocuments.findFirst({
        where: {
          archivedAt: { isNull: true },
          audience: "public",
          id: documentId,
          organizationId: actor.organizationId,
          origin: "site",
          provedDomain: { isNull: true },
        },
        with: { organization: { columns: { domain: true } } },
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

  const result = await db.transaction(async (tx) => {
    await lockNames(tx);
    await lockBrandProducts(tx, organizationId);

    const used =
      (
        await tx
          .delete(tables.verifications)
          .where(matching.verifications({ expiresAt: { gt: new Date() }, id, identifier }))
      ).rowCount ?? 0;

    if (used === 0) {
      return { status: "expired" as const };
    }

    if (method === "email" && (await isRunByAnother({ domain, organizationId }, tx))) {
      return { status: "hasOwner" as const };
    }

    const count =
      (
        await tx
          .update(tables.brandDocuments)
          .set({
            proof: method,
            provedAt: new Date(),
            provedDomain: domain,
            // A reading still going on began before it was theirs, so it no longer holds the website.
            runId: null,
            state: "owed",
          })
          .where(
            matching.brandDocuments({
              archivedAt: { isNull: true },
              id: websiteId,
              organizationId,
              provedDomain: { isNull: true },
            }),
          )
      ).rowCount ?? 0;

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
