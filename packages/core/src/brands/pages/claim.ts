import "server-only";
import { type BrandClaimProof, type TransactionClient, prisma } from "@zoonk/db";
import { reportFailure } from "@zoonk/utils/logger";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { DOCUMENT_USES } from "../documents/contract";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { siteUrl } from "../sites/site-url";
import { takeBackDomain } from "../websites/drop-proofs";
import { checkName, isNameOfDomain, lockNames, makeWay } from "./address";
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
import { HANDOVER_TIMEOUT, giveBrandPage } from "./give-page";
import { proofInstructions } from "./proofs";
import { startPages } from "./start-pages";

/**
 * What's wrong with the address they picked for a page nobody runs yet: `unrelated` doesn't come
 * from their website. The one we kept for the page, or staff gave it, is always theirs to take.
 */
async function findNameProblem({
  context,
  tx,
}: {
  context: Pick<Context, "domain" | "row" | "slug">;
  tx: TransactionClient;
}) {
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

  const name = await checkName({
    domain,
    organizationId: row.organizationId,
    proven: true,
    slug,
    tx,
  });

  return name === "available" ? null : name;
}

/** Someone with no account proves their address and makes the account with one code, on zoonk.com. */
async function beginVisitorClaim({ email: typed, organizationId, slug }: Claim) {
  const page = await findClaimable({ email: typed, method: "email", organizationId, userId: null });

  if (page.status !== "ready") {
    return page;
  }

  const { domain, email } = page;
  const nameProblem = await findNameProblem({ context: { ...page, slug }, tx: prisma });
  return nameProblem ? { status: nameProblem } : mailVisitorCode({ domain, email, organizationId });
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
    tx.member.count({ where: { organizationId } }),
    tx.brandPerson.count({ where: { organizationId } }),
    tx.subscription.count({ where: { referenceId: organizationId } }),
    tx.brandDocument.count({
      where: { NOT: { ...DOCUMENT_USES.product, origin: "site" }, organizationId },
    }),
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

/** The code, line or sign-in that proved the claim, which taking the page uses up. */
type UsedProof = { id: string; identifier: string; method: BrandClaimProof };

async function takePage(context: Context, { id, identifier, method }: UsedProof) {
  const { domain, row, slug, userId } = context;
  const { organizationId } = row;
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

    // A mailbox is worth no more than the one another company showed.
    const retaken = method === "email" ? [] : await takeBackDomain(tx, { domain, organizationId });

    if (fresh.claimedAt) {
      return { ...(await settleClaimed({ context, method, organizationId, tx })), retaken };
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
      retaken,
      slug,
      status: "claimed" as const,
    };
  }, HANDOVER_TIMEOUT);
}

async function finishClaim(context: Context, proof: UsedProof) {
  const { domain, email, row } = context;
  const { organizationId } = row;
  const result = await takePage(context, proof);

  const retaken = "retaken" in result ? (result.retaken ?? []) : [];
  revalidateCourseContent(retaken.flatMap((id) => sitePageTags(id)));

  if (result.status !== "claimed") {
    return result.status === "disputed" ? { status: result.status } : result;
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
    proof.method === "email" &&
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

/**
 * `claimed` makes this person the page's owner. `disputed` means they proved it but the page is
 * someone else's, so staff decide and write to them. `pending` is a proof the website doesn't show
 * yet, and `changed` a page that changed hands meanwhile: both are worth another try.
 */
export async function finishBrandClaim(input: Claim & { id: string; token: string }) {
  const context = await claimContext(input, await readClaimant(input.organizationId));

  if (context.status !== "ready") {
    return context;
  }

  // Before the code is spent, so a name someone just took doesn't cost them another email.
  const nameProblem = await findNameProblem({ context, tx: prisma });

  if (nameProblem) {
    return { status: nameProblem };
  }

  const proof = await checkProof({ ...input, context });

  if (proof !== "proved") {
    return { status: proof };
  }

  return finishClaim(context, {
    id: input.id,
    identifier: context.identifier,
    method: input.method,
  });
}

/**
 * Takes the page with the address this session proved by signing in with its code. `expired` when it
 * proved none lately, whatever address its account has.
 */
export async function finishProvenClaim({
  organizationId,
  slug,
}: Pick<Claim, "organizationId" | "slug">) {
  const proof = await findProof(organizationId);

  if (!proof) {
    return { status: "expired" as const };
  }

  const { claimant, email, id, identifier } = proof;
  const context = await claimContext({ email, method: "email", organizationId, slug }, claimant);

  return context.status === "ready"
    ? finishClaim(context, { id, identifier, method: "email" })
    : context;
}
