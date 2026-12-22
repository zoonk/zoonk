import "server-only";
import { createHmac, randomBytes, randomInt } from "node:crypto";
import { getAuthSecret } from "@zoonk/auth/auth-secret";
import { type BrandClaimProof, prisma } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { requestSiteHost } from "../sites/request";
import { siteIdentity } from "../sites/site-auth";
import { lockNames } from "./address";
import { checkWebProof, eligibleAddress } from "./proofs";

export type Claim = {
  /** For the `email` method, an address at the website's own domain. */
  email?: string;
  method: BrandClaimProof;
  organizationId: string;
  /** The name they want before `.zoonk.app`. A page someone already runs keeps its own. */
  slug: string;
};

const EMAIL_TTL = 10 * MS_PER_MINUTE;
const WEB_TTL = MS_PER_DAY;
const CODE_MIN = 100_000;
const CODE_LIMIT = 1_000_000;
const TOKEN_BYTES = 32;
/** Active at once, for one person and method, and for one address whoever asks. */
const MAX_CODES = 5;
const PROOFS = new Set<BrandClaimProof>(["dns", "email", "file", "tag"]);
const SPENT = "spent";

function digest(value: string) {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("Missing auth secret");
  }

  return createHmac("sha256", secret).update(value).digest("hex");
}

/** On the company's own site they needn't have agreed to share anything with it to claim it. */
async function readAccount(organizationId: string) {
  const request = await headers();
  const host = requestSiteHost(request);

  if (host === null) {
    return getSession();
  }

  const visitor = host ? await siteIdentity({ host, request }) : null;

  return visitor && !visitor.site.custom && visitor.site.organizationId === organizationId
    ? visitor
    : null;
}

async function claimingUser(organizationId: string) {
  const account = await readAccount(organizationId);

  if (!account || account.user.isAnonymous) {
    return null;
  }

  const session = await prisma.session.findUnique({
    select: { userId: true },
    where: {
      expiresAt: { gt: new Date() },
      id: account.session.id,
      impersonatedBy: null,
      user: { OR: [{ banned: false }, { banned: null }], isAnonymous: false },
      userId: account.user.id,
    },
  });

  return session?.userId ?? null;
}

export async function claimContext(input: Claim) {
  const { method, organizationId } = input;
  const userId = PROOFS.has(method) ? await claimingUser(organizationId) : null;

  if (!userId) {
    return { status: "refused" } as const;
  }

  const row = await prisma.brandSite.findUnique({
    include: { organization: { include: { members: { where: { role: "owner", userId } } } } },
    where: {
      organizationId,
      removedAt: null,
      state: { in: ["ready", "needsProof", "unreadable"] },
    },
  });

  const domain = row?.organization.domain;

  if (!row || !domain) {
    return { status: "refused" } as const;
  }

  const byEmail = method === "email";

  if (
    row.claimedAt &&
    row.organization.members.length > 0 &&
    (byEmail || row.claimProof !== "email")
  ) {
    return { status: "yours" } as const;
  }

  if (byEmail && row.claimedAt) {
    return { status: "hasOwner" } as const;
  }

  const email = byEmail ? (input.email?.trim().toLowerCase() ?? "") : "";

  if (byEmail && (row.state !== "ready" || !eligibleAddress({ domain, email }))) {
    return { status: "address" } as const;
  }

  const target = `:${method}:${digest(JSON.stringify([organizationId, domain, email]))}`;

  return {
    domain,
    email,
    identifier: `brand-claim:${userId}${target}`,
    row,
    slug: row.claimedAt ? row.organization.slug : input.slug,
    status: "ready",
    target,
    userId,
  } as const;
}

export type Context = Extract<Awaited<ReturnType<typeof claimContext>>, { status: "ready" }>;

/** A new code or token for this claim, stored hashed. Null when too many are still open. */
export async function saveProof({
  context,
  method,
}: {
  context: Context;
  method: BrandClaimProof;
}) {
  const { identifier, target, userId } = context;
  const byEmail = method === "email";
  const expiresAt = new Date(Date.now() + (byEmail ? EMAIL_TTL : WEB_TTL));

  const token = byEmail
    ? String(randomInt(CODE_MIN, CODE_LIMIT))
    : randomBytes(TOKEN_BYTES).toString("base64url");

  const saved = await prisma.$transaction(async (tx) => {
    await lockNames(tx);
    const active = { expiresAt: { gt: new Date() } };

    const [asked, sent] = await Promise.all([
      tx.verification.count({
        where: { ...active, identifier: { startsWith: `brand-claim:${userId}:${method}:` } },
      }),
      byEmail
        ? tx.verification.count({
            where: { ...active, identifier: { endsWith: target, startsWith: "brand-claim:" } },
          })
        : 0,
    ]);

    return asked >= MAX_CODES || sent >= MAX_CODES
      ? null
      : tx.verification.create({
          data: { expiresAt, identifier, value: digest(identifier + token) },
        });
  });

  return saved && { expiresAt, id: saved.id, token };
}

/** One try for each code, right or wrong, so nobody can count up to it. */
async function spend({ id, value }: { id: string; value: string }) {
  const { count } = await prisma.verification.updateMany({
    data: { value: SPENT },
    where: { expiresAt: { gt: new Date() }, id, value },
  });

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

  const proof = await prisma.verification.findFirst({
    where: { expiresAt: { gt: new Date() }, id, identifier, value: { not: SPENT } },
  });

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
