import "server-only";
import { createHmac, randomBytes, randomInt } from "node:crypto";
import { getAuthSecret } from "@zoonk/auth/auth-secret";
import { type BrandClaimProof, prisma } from "@zoonk/db";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { headers } from "next/headers";
import { getSession } from "../../users/get-session";
import { countOnceToday } from "../_utils/daily-count";
import { requestSiteHost } from "../sites/request";
import { siteIdentity } from "../sites/site-auth";
import { lockNames } from "./address";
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

const EMAIL_TTL = 10 * MS_PER_MINUTE;
const WEB_TTL = MS_PER_DAY;
/** Eight digits: with a company's daily codes tried once each, guessing one is hopeless. */
const CODE_MIN = 10_000_000;
const CODE_LIMIT = 100_000_000;
const TOKEN_BYTES = 32;
/** Active at once, for one person and method. */
const MAX_PROOFS = 5;
/** Codes mailed to one company's domain, whoever asks and whatever address they type. */
const MAX_OPEN_CODES = 5;
const MAX_DAILY_CODES = 20;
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

  return {
    domain,
    email,
    identifier: `brand-claim:${userId}:${method}:${digest(JSON.stringify([organizationId, domain, email]))}`,
    row,
    slug: row.claimedAt ? row.organization.slug : input.slug,
    status: "ready",
    userId,
  } as const;
}

export type Context = Extract<Awaited<ReturnType<typeof claimContext>>, { status: "ready" }>;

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

  const token = byEmail
    ? String(randomInt(CODE_MIN, CODE_LIMIT))
    : randomBytes(TOKEN_BYTES).toString("base64url");

  return prisma.$transaction(async (tx) => {
    await lockNames(tx);

    const open = await tx.verification.count({
      where: {
        expiresAt: { gt: new Date() },
        identifier: { startsWith: `brand-claim:${userId}:${method}:` },
      },
    });

    if (open >= MAX_PROOFS) {
      return { status: byEmail ? "mailLimited" : "limited" } as const;
    }

    const canMail =
      !byEmail ||
      (await countOnceToday(tx, {
        burst: { limit: MAX_OPEN_CODES, ms: EMAIL_TTL },
        key: `brand-claim-mail:${row.organizationId}`,
        limit: MAX_DAILY_CODES,
      }));

    if (!canMail) {
      return { status: "mailLimited" } as const;
    }

    const { id } = await tx.verification.create({
      data: { expiresAt, identifier, value: digest(identifier + token) },
    });

    return { expiresAt, id, status: "saved", token } as const;
  });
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
