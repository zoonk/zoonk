import "server-only";
import {
  type BrandClaimProof,
  type BrandSite,
  type TransactionClient,
  db,
  eq,
  foundRow,
  matching,
  sameAs,
  tables,
} from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { companyNameTag } from "../../cache/tags";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { askForAcademy } from "../academy/owe-academy";
import { DOCUMENT_USES } from "../documents/contract";
import { sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { takeBackDomain } from "../websites/drop-proofs";
import { lockNames } from "./address";
import { openClaimDispute } from "./claim-disputes";
import { finishHandover, tellAboutClaim } from "./claim-news";
import {
  type Claim,
  type Context,
  checkProof,
  claimContext,
  findClaimable,
  mailClaimCode,
  readClaimant,
  saveProof,
} from "./claim-proof";
import { findProof, mailVisitorCode } from "./claim-sign-in";
import { applyCorrections } from "./company-corrections";
import { type CompanyCorrections } from "./corrections-contract";
import { HANDOVER_TIMEOUT, giveBrandPage } from "./give-page";
import { proofInstructions } from "./proofs";
import { startPages } from "./start-pages";

/** Someone with no account proves their address and makes the account with one code, on zoonk.com. */
async function beginVisitorClaim({ email: typed, organizationId }: Claim) {
  const page = await findClaimable({ email: typed, method: "email", organizationId, userId: null });

  if (page.status !== "ready") {
    return page;
  }

  const { domain, email } = page;
  return mailVisitorCode({ domain, email, organizationId });
}

/**
 * Starts proving that this person may run a company's page. `sent` mailed a code; `signIn` mailed one
 * to someone with no account, who enters it where they sign in (`enterClaimCode`); `proof` is a
 * record, file or tag for the website, checked by `finishBrandClaim` as often as they ask.
 * `hasOwner` means only a proof on the website counts now, as `mailLimited` does for a day once the
 * company's domain got too many codes, and `yours` that they already run it.
 */
export async function beginBrandClaim(input: Claim) {
  const claimant = await readClaimant(input.organizationId);

  if (claimant.status === "visitor" && input.method === "email") {
    return beginVisitorClaim(input);
  }

  const context = await claimContext(input, claimant);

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
    await mailClaimCode({ code: token, domain, email, signsIn: false });
    return { expiresAt, id, status: "sent" as const };
  }

  return {
    expiresAt,
    id,
    record: proofInstructions({ domain, method, token }),
    status: "proof" as const,
    token,
  };
}

/**
 * Someone alone on a page they claimed with an address loses it to whoever runs the website, and the
 * other websites they connected say nothing about whose it is. A page
 * with a team, a plan or learners holds other people's data, a domain can change hands, and one that
 * already went to someone else may just have been given back, so staff look at those.
 */
async function isFreeToTake(tx: TransactionClient, organizationId: string) {
  const [members, ...held] = await Promise.all([
    tx.$count(tables.members, eq(tables.members.organizationId, organizationId)),
    tx.$count(tables.brandPeople, eq(tables.brandPeople.organizationId, organizationId)),
    tx.$count(tables.subscriptions, eq(tables.subscriptions.referenceId, organizationId)),
    tx.$count(
      tables.brandDocuments,
      matching.brandDocuments({
        NOT: { ...DOCUMENT_USES.product, origin: "site" },
        organizationId,
      }),
    ),
    tx.$count(tables.invitations, eq(tables.invitations.organizationId, organizationId)),
    tx.$count(
      tables.brandProblems,
      matching.brandProblems({ organizationId, ticketCount: { gt: 0 } }),
    ),
    tx.$count(tables.brandHandovers, eq(tables.brandHandovers.organizationId, organizationId)),
  ]);

  return members <= 1 && held.every((count) => count === 0);
}

async function settleClaimed({
  context,
  method,
  organizationId,
  tx,
}: {
  context: Context;
  method: BrandClaimProof;
  organizationId: string;
  tx: TransactionClient;
}) {
  const { row, userId } = context;
  const people = [{ role: "owner", userId }];

  if (row.organization.members.length > 0) {
    foundRow(
      await tx
        .update(tables.brandSites)
        .set({ claimProof: method })
        .where(eq(tables.brandSites.organizationId, organizationId))
        .returning({ id: tables.brandSites.id }),
    );

    return { former: null, job: null, status: "claimed" as const };
  }

  if (row.claimProof === "email" && (await isFreeToTake(tx, organizationId))) {
    const former = await giveBrandPage(tx, { organizationId, people, proof: method });
    return { former, job: null, status: "claimed" as const };
  }

  await openClaimDispute({ organizationId, proof: method, tx, userId });
  return { status: "disputed" as const };
}

/** The code, line or sign-in that proved the claim, which taking the page uses up. */
type UsedProof = { id: string; identifier: string; method: BrandClaimProof };

/**
 * Where a page goes once it has an owner. One that waited for proof is read now. One we made ahead
 * becomes its team's to look at: only they show it to anyone else, when they go live.
 */
const CLAIMED_STATE: Partial<Record<BrandSite["state"], BrandSite["state"]>> = {
  needsProof: "reading",
  ready: "draft",
};

async function takePage({
  context,
  corrections,
  proof: { id, identifier, method },
}: {
  context: Context;
  corrections: CompanyCorrections | null;
  proof: UsedProof;
}) {
  const { domain, row, userId } = context;
  const { organizationId } = row;
  const people = [{ role: "owner", userId }];

  return db.transaction(async (tx) => {
    await lockNames(tx);
    await lockBrandProducts(tx, organizationId);

    const fresh = await tx.query.brandSites.findFirst({
      where: {
        claimProof: sameAs(row.claimProof),
        claimedAt: sameAs(row.claimedAt),
        organization: { domain },
        organizationId,
        removedAt: { isNull: true },
        state: row.state,
      },
    });

    if (!fresh) {
      return { status: "changed" as const };
    }

    const used = await tx
      .delete(tables.verifications)
      .where(matching.verifications({ expiresAt: { gt: new Date() }, id, identifier }));

    if ((used.rowCount ?? 0) === 0) {
      return { status: "expired" as const };
    }

    // A mailbox is worth no more than the one another company showed.
    const retaken = method === "email" ? [] : await takeBackDomain(tx, { domain, organizationId });

    if (fresh.claimedAt) {
      return { ...(await settleClaimed({ context, method, organizationId, tx })), retaken };
    }

    const former = await giveBrandPage(tx, { organizationId, people, proof: method });

    const { state } = foundRow(
      await tx
        .update(tables.brandSites)
        .set({ state: CLAIMED_STATE[fresh.state] ?? fresh.state })
        .where(eq(tables.brandSites.organizationId, organizationId))
        .returning(),
    );

    if (corrections && state === "found") {
      await applyCorrections(tx, { corrections, organizationId });
    }

    // We made it ahead, so its courses are there and its first lesson isn't.
    if (state === "draft") {
      await askForAcademy(tx, { organizationId, userId });
    }

    return {
      former,
      job: state === "reading" ? { language: fresh.languages[0] ?? "en", organizationId } : null,
      retaken,
      status: "claimed" as const,
    };
  }, HANDOVER_TIMEOUT);
}

async function finishClaim(claim: Parameters<typeof takePage>[0]) {
  const { context, proof } = claim;
  const { domain, email, row } = context;
  const { organizationId } = row;
  const { slug } = row.organization;
  const result = await takePage(claim);

  const retaken = "retaken" in result ? (result.retaken ?? []) : [];
  revalidateCourseContent(retaken.flatMap((id) => sitePageTags(id)));

  if (result.status !== "claimed") {
    return result.status === "disputed" ? { status: result.status } : result;
  }

  const { former, job } = result;
  revalidateCourseContent([...sitePageTags(organizationId), companyNameTag(slug)]);

  const news = {
    // As we read it: what a stranger typed never speaks in an email to the company.
    company: row.organization.name,
    domain,
    email,
    language: row.languages[0] ?? "en",
    url: siteUrl({ path: "/", slug }),
  };

  await Promise.all([
    proof.method === "email" &&
      tellAboutClaim({ ...news, news: "claimed", to: [`postmaster@${domain}`] }),
    former && finishHandover({ former, news }),
    // The page is theirs now. The screen that waits for its words starts a lost run again.
    job &&
      startPages([job]).catch((error: unknown) => {
        reportFailure("A claimed company page's writing didn't start", { error });
      }),
  ]);

  return { status: "claimed" as const };
}

/** What they fixed in the company we found, which counts only while nobody runs its page. */
type Corrected = { corrections?: CompanyCorrections | null };

/**
 * `claimed` makes this person the page's owner. `disputed` means they proved it but the page is
 * someone else's, so staff decide and write to them. `pending` is a proof the website doesn't show
 * yet, and `changed` a page that changed hands meanwhile: both are worth another try.
 */
export async function finishBrandClaim({
  corrections = null,
  ...input
}: Claim & Corrected & { id: string; token: string }) {
  const context = await claimContext(input, await readClaimant(input.organizationId));

  if (context.status !== "ready") {
    return context;
  }

  const proof = await checkProof({ ...input, context });

  if (proof !== "proved") {
    return { status: proof };
  }

  return finishClaim({
    context,
    corrections,
    proof: { id: input.id, identifier: context.identifier, method: input.method },
  });
}

/**
 * Takes the page with the address this session proved by signing in with its code. `expired` when it
 * proved none lately, whatever address its account has.
 */
export async function finishProvenClaim({
  corrections = null,
  organizationId,
}: Corrected & Pick<Claim, "organizationId">) {
  const proof = await findProof(organizationId);

  if (!proof) {
    return { status: "expired" as const };
  }

  const { claimant, email, id, identifier } = proof;
  const context = await claimContext({ email, method: "email", organizationId }, claimant);

  return context.status === "ready"
    ? finishClaim({ context, corrections, proof: { id, identifier, method: "email" } })
    : context;
}
