import "server-only";
import { randomBytes } from "node:crypto";
import { sendBrandClaimCode } from "@zoonk/auth/brand-claim-emails";
import {
  type BrandClaimProof,
  type TransactionClient,
  and,
  countRows,
  likePattern,
  or,
  prisma,
} from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { countOnceToday } from "../_utils/daily-count";
import { findLiveSite } from "../sites/get-site";
import { requestSiteHost } from "../sites/request";
import { siteIdentity } from "../sites/site-auth";
import { lockNames } from "./address";
import { digest, randomCode } from "./claim-code";
import { eligibleAddress } from "./company-email";
import { checkWebProof } from "./proofs";

export type Claim = {
  /** For the `email` method, an address at the website's own domain. */
  email?: string;
  method: BrandClaimProof;
  organizationId: string;
  /** The name they want before `.zoonk.app`. A page someone already runs keeps its own. */
  slug: string;
};

/** How long a mailed code works, and how long what it proved waits for the claim. */
export const EMAIL_TTL = 10 * MS_PER_MINUTE;
const WEB_TTL = MS_PER_DAY;
const TOKEN_BYTES = 32;
const REPLY_BYTES = 16;
/** Active at once, for one person and method. */
const MAX_PROOFS = 5;
/**
 * Codes mailed to one company's domain, whatever address is typed, for people with an account and
 * again for visitors. Each is tried
 * once, so guessing one is hopeless.
 */
const MAX_OPEN_CODES = 5;
const MAX_DAILY_CODES = 20;
const PROOFS = new Set<BrandClaimProof>(["dns", "email", "file", "tag"]);
export const SPENT = "spent";

/**
 * On the company's own site they needn't have agreed to share anything with it to claim it. Nobody
 * signed in there is a `visitor`, once this browser may see the page at all.
 */
async function readAccount(organizationId: string) {
  const request = await headers();
  const host = requestSiteHost(request);

  if (host === null) {
    return getSession();
  }

  const account = host ? await siteIdentity({ host, request }) : null;
  const site = account?.site ?? (host ? await findLiveSite(host, request) : null);

  if (!site || site.custom || site.organizationId !== organizationId) {
    return null;
  }

  return account && !account.user.isAnonymous ? account : ("visitor" as const);
}

/** Who asks for a company's page: someone with a live account, a `visitor` to its site, or `refused`. */
export async function readClaimant(organizationId: string) {
  const account = await readAccount(organizationId);

  if (account === "visitor") {
    return { status: "visitor" } as const;
  }

  if (!account || account.user.isAnonymous) {
    return { status: "refused" } as const;
  }

  const session = await prisma.orm.public.Session.where((row) =>
    and(
      row.expiresAt.gt(new Date()),
      row.id.eq(account.session.id),
      row.impersonatedBy.isNull(),
      row.user.some((user) =>
        and(or(user.banned.eq(false), user.banned.isNull()), user.isAnonymous.eq(false)),
      ),
      row.userId.eq(account.user.id),
    ),
  )
    .select("id", "userId")
    .first();

  return session
    ? ({ sessionId: session.id, status: "account", userId: session.userId } as const)
    : ({ status: "refused" } as const);
}

type Claimant = Awaited<ReturnType<typeof readClaimant>>;

/** The page, when this person may still prove it's theirs this way. */
export async function findClaimable({
  email: typed,
  method,
  organizationId,
  userId,
}: Omit<Claim, "slug"> & { userId: string | null }) {
  const row = await prisma.orm.public.BrandSite.where((brandSite) =>
    and(
      brandSite.organizationId.eq(organizationId),
      brandSite.removedAt.isNull(),
      brandSite.state.in(["ready", "needsProof", "unreadable"]),
    ),
  )
    .include("organization", (organizationRows) =>
      organizationRows.include("members", (members) =>
        members.where((member) =>
          and(member.role.eq("owner"), member.userId.in(userId ? [userId] : [])),
        ),
      ),
    )
    .first();

  const domain = row?.organization?.domain;

  if (!row?.organization || !domain) {
    return { status: "refused" } as const;
  }

  const { organization } = row;
  const byEmail = method === "email";

  if (row.claimedAt && organization.members.length > 0 && (byEmail || row.claimProof !== "email")) {
    return { status: "yours" } as const;
  }

  if (byEmail && row.claimedAt) {
    return { status: "hasOwner" } as const;
  }

  const email = byEmail ? (typed?.trim().toLowerCase() ?? "") : "";

  if (byEmail && (row.state !== "ready" || !eligibleAddress({ domain, email }))) {
    return { status: "address" } as const;
  }

  return { domain, email, row: { ...row, organization }, status: "ready" } as const;
}

export async function claimContext(input: Claim, claimant: Claimant) {
  const { method, organizationId, slug } = input;

  if (claimant.status !== "account" || !PROOFS.has(method)) {
    return { status: "refused" } as const;
  }

  const { userId } = claimant;
  const page = await findClaimable({ ...input, userId });

  if (page.status !== "ready") {
    return page;
  }

  const { domain, email, row } = page;

  return {
    ...page,
    identifier: `brand-claim:${userId}:${method}:${digest(JSON.stringify([organizationId, domain, email]))}`,
    slug: row.claimedAt ? row.organization.slug : slug,
    userId,
  } as const;
}

export type Context = Extract<Awaited<ReturnType<typeof claimContext>>, { status: "ready" }>;

/**
 * Counts a code about to be mailed to this company's domain, under `lockNames`. False once it had too
 * many. Visitors' codes count apart, so a stranger with no account can't use up those of people with one.
 */
export function countMailedCode(
  tx: TransactionClient,
  { asker, organizationId }: { asker: "account" | "visitor"; organizationId: string },
) {
  return countOnceToday(tx, {
    burst: { limit: MAX_OPEN_CODES, ms: EMAIL_TTL },
    key: `brand-claim-mail:${asker === "visitor" ? "visitor:" : ""}${organizationId}`,
    limit: MAX_DAILY_CODES,
  });
}

export async function mailClaimCode({
  code,
  domain,
  email,
  signsIn,
}: {
  code: string;
  domain: string;
  email: string;
  signsIn: boolean;
}) {
  await sendBrandClaimCode({
    code,
    domain,
    replyTo: `claim-${randomBytes(REPLY_BYTES).toString("hex")}@zoonk.com`,
    signsIn,
    to: email,
  });
}

/**
 * A new code or token for this claim, stored hashed. `mailLimited` when this person or the company's
 * domain got too many codes, which any proof on its website gets around, so a stranger asking for
 * them never keeps the company out. `limited` when too many website proofs are still open.
 */
export async function saveProof({
  context,
  method,
}: {
  context: Context;
  method: BrandClaimProof;
}) {
  const { identifier, row, userId } = context;
  const byEmail = method === "email";
  const expiresAt = new Date(Date.now() + (byEmail ? EMAIL_TTL : WEB_TTL));

  const token = byEmail ? randomCode() : randomBytes(TOKEN_BYTES).toString("base64url");

  return prisma.transaction(async (tx) => {
    await lockNames(tx);

    const open = await countRows(
      tx.orm.public.Verification.where((verification) =>
        and(
          verification.expiresAt.gt(new Date()),
          verification.identifier.like(likePattern.startsWith(`brand-claim:${userId}:${method}:`)),
        ),
      ),
    );

    if (open >= MAX_PROOFS) {
      return { status: byEmail ? "mailLimited" : "limited" } as const;
    }

    const canMail =
      !byEmail ||
      (await countMailedCode(tx, { asker: "account", organizationId: row.organizationId }));

    if (!canMail) {
      return { status: "mailLimited" } as const;
    }

    const { id } = await tx.orm.public.Verification.create({
      expiresAt,
      identifier,
      value: digest(identifier + token),
    });

    return { expiresAt, id, status: "saved", token } as const;
  });
}

/** One try for each code, right or wrong, so nobody can count up to it. */
export async function spend({ id, value }: { id: string; value: string }) {
  const count = await prisma.orm.public.Verification.where((row) =>
    and(row.expiresAt.gt(new Date()), row.id.eq(id), row.value.eq(value)),
  ).updateAndCount({ value: SPENT });

  return count > 0;
}

export async function checkProof({
  context,
  id,
  method,
  token,
}: {
  context: Context;
  id: string;
  method: BrandClaimProof;
  token: string;
}): Promise<"expired" | "pending" | "proved" | "refused"> {
  const { domain, identifier } = context;

  const proof = await prisma.orm.public.Verification.where((row) =>
    and(
      row.expiresAt.gt(new Date()),
      row.id.eq(id),
      row.identifier.eq(identifier),
      row.value.neq(SPENT),
    ),
  ).first();

  if (!proof || (method === "email" && !(await spend(proof)))) {
    return "expired";
  }

  if (proof.value !== digest(identifier + token)) {
    return "refused";
  }

  if (method === "email") {
    return "proved";
  }

  // oxlint-disable-next-line zoonk/no-silent-catch -- A site or DNS that doesn't answer hasn't proved anything yet, and the person checks again.
  const { data: isThere } = await safeAsync(() => checkWebProof({ domain, method, token }));
  return isThere ? "proved" : "pending";
}
