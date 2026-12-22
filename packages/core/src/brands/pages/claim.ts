import "server-only";
import { randomBytes } from "node:crypto";
import { sendBrandClaimCode } from "@zoonk/auth/brand-claim-emails";
import { type BrandClaimProof, type TransactionClient, prisma } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { checkName, isNameOfDomain, lockNames, makeWay } from "./address";
import { openClaimDispute } from "./claim-disputes";
import { finishHandover, tellAboutClaim } from "./claim-news";
import { type Claim, type Context, checkProof, claimContext, saveProof } from "./claim-proof";
import { HANDOVER_TIMEOUT, giveBrandPage } from "./give-page";
import { proofInstructions } from "./proofs";
import { startPages } from "./start-pages";

const REPLY_BYTES = 16;

/**
 * What's wrong with the address they picked for a page nobody runs yet: `unrelated` doesn't come
 * from their website. The one we kept for the page, or staff gave it, is always theirs to take.
 */
async function findNameProblem({ context, tx }: { context: Context; tx: TransactionClient }) {
  const { domain, row, slug } = context;

  if (row.claimedAt) {
    return null;
  }

  if (
    slug !== row.organization.slug &&
    !isNameOfDomain({ domain, name: row.organization.name, slug })
  ) {
    return "unrelated" as const;
  }

  const name = await checkName({ organizationId: row.organizationId, proven: true, slug, tx });
  return name === "available" ? null : name;
}

/**
 * Starts proving that this person may run a company's page. `sent` mailed a code; `proof` is a
 * record, file or tag for the website, checked by `finishBrandClaim` as often as they ask.
 * `hasOwner` means only a proof on the website counts now, as `mailLimited` does for a day once the
 * company's domain got too many codes, and `yours` that they already run it.
 */
export async function beginBrandClaim(input: Claim) {
  const context = await claimContext(input);

  if (context.status !== "ready") {
    return context;
  }

  const { domain, email } = context;
  const { method } = input;
  const nameProblem = await findNameProblem({ context, tx: prisma });

  if (nameProblem) {
    return { status: nameProblem };
  }

  const proof = await saveProof({ context, method });

  if (proof.status !== "saved") {
    return proof;
  }

  const { expiresAt, id, token } = proof;

  if (method === "email") {
    await sendBrandClaimCode({
      code: token,
      domain,
      replyTo: `claim-${randomBytes(REPLY_BYTES).toString("hex")}@zoonk.com`,
      to: email,
    });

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
 * Someone alone on a page they claimed with an address loses it to whoever runs the website. A page
 * with a team, a plan or learners holds other people's data, a domain can change hands, and one that
 * already went to someone else may just have been given back, so staff look at those.
 */
async function isFreeToTake(tx: TransactionClient, organizationId: string) {
  const [members, ...held] = await Promise.all([
    tx.member.count({ where: { organizationId } }),
    tx.brandPerson.count({ where: { organizationId } }),
    tx.subscription.count({ where: { referenceId: organizationId } }),
    tx.brandDocument.count({ where: { organizationId } }),
    tx.invitation.count({ where: { organizationId } }),
    tx.brandProblem.count({ where: { organizationId, ticketCount: { gt: 0 } } }),
    tx.brandHandover.count({ where: { organizationId } }),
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
  const { row, slug, userId } = context;
  const people = [{ role: "owner", userId }];

  if (row.organization.members.length > 0) {
    await tx.brandSite.update({ data: { claimProof: method }, where: { organizationId } });
    return { former: null, job: null, moved: [], slug, status: "claimed" as const };
  }

  if (row.claimProof === "email" && (await isFreeToTake(tx, organizationId))) {
    const former = await giveBrandPage(tx, { organizationId, people, proof: method });
    return { former, job: null, moved: [], slug, status: "claimed" as const };
  }

  await openClaimDispute({ organizationId, proof: method, tx, userId });
  return { status: "disputed" as const };
}

async function takePage(context: Context, { id, method, organizationId }: Claim & { id: string }) {
  const { domain, identifier, row, slug, userId } = context;
  const people = [{ role: "owner", userId }];

  return prisma.$transaction(async (tx) => {
    await lockNames(tx);
    await lockBrandProducts(tx, organizationId);

    const fresh = await tx.brandSite.findUnique({
      where: {
        claimProof: row.claimProof,
        claimedAt: row.claimedAt,
        organization: { domain },
        organizationId,
        removedAt: null,
        state: row.state,
      },
    });

    if (!fresh) {
      return { status: "changed" as const };
    }

    const nameProblem = await findNameProblem({ context, tx });

    if (nameProblem) {
      return { status: nameProblem };
    }

    const used = await tx.verification.deleteMany({
      where: { expiresAt: { gt: new Date() }, id, identifier },
    });

    if (used.count === 0) {
      return { status: "expired" as const };
    }

    if (fresh.claimedAt) {
      return settleClaimed({ context, method, organizationId, tx });
    }

    const needsPage = fresh.state === "needsProof";
    const moved = await makeWay({ organizationId, slug, tx });
    await tx.organization.update({ data: { slug }, where: { id: organizationId } });
    const former = await giveBrandPage(tx, { organizationId, people, proof: method });

    await tx.brandSite.update({
      data: { state: needsPage ? "reading" : fresh.state },
      where: { organizationId },
    });

    return {
      former,
      job: needsPage ? { language: fresh.languages[0] ?? "en", organizationId } : null,
      moved,
      slug,
      status: "claimed" as const,
    };
  }, HANDOVER_TIMEOUT);
}

/**
 * `claimed` makes this person the page's owner. `disputed` means they proved it but the page is
 * someone else's, so staff decide and write to them. `pending` is a proof the website doesn't show
 * yet, and `changed` a page that changed hands meanwhile: both are worth another try.
 */
export async function finishBrandClaim(input: Claim & { id: string; token: string }) {
  const context = await claimContext(input);

  if (context.status !== "ready") {
    return context;
  }

  const { domain, email, row } = context;
  const { method, organizationId } = input;

  // Before the code is spent, so a name someone just took doesn't cost them another email.
  const nameProblem = await findNameProblem({ context, tx: prisma });

  if (nameProblem) {
    return { status: nameProblem };
  }

  const proof = await checkProof({ ...input, context });

  if (proof !== "proved") {
    return { status: proof };
  }

  const result = await takePage(context, input);

  if (result.status !== "claimed") {
    return result;
  }

  const { former, job, moved, slug } = result;

  revalidateCourseContent([
    ...sitePageTags(organizationId),
    siteHostTag(`${slug}.zoonk.app`),
    siteHostTag(`${row.organization.slug}.zoonk.app`),
    ...moved.flatMap((page) => [...sitePageTags(page.id), siteHostTag(`${page.slug}.zoonk.app`)]),
  ]);

  const news = {
    company: row.organization.name,
    domain,
    email,
    language: row.languages[0] ?? "en",
    url: siteUrl({ path: "/", slug }),
  };

  await Promise.all([
    method === "email" &&
      tellAboutClaim({ ...news, news: "claimed", to: [`postmaster@${domain}`] }),
    former && finishHandover({ former, news }),
    // The page is theirs now. The screen that waits for its words starts a lost run again.
    job &&
      startPages([job]).catch((error: unknown) => {
        reportFailure("A claimed company page's writing didn't start", { error });
      }),
  ]);

  return { slug, status: "claimed" as const };
}
