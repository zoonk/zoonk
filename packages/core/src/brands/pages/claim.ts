import "server-only";
import { createHmac, randomBytes, randomInt } from "node:crypto";
import { getAuthSecret } from "@zoonk/auth/auth-secret";
import { type BrandSite, prisma } from "@zoonk/db";
import { sendEmail } from "@zoonk/mailer";
import { MS_PER_DAY, MS_PER_MINUTE } from "@zoonk/utils/date";
import { safeAsync } from "@zoonk/utils/error";
import { revalidateCourseContent } from "../../cache/revalidate-course-content";
import { lockBrandProducts } from "../../library/products/brand-lock";
import { getLearnerSession } from "../../users/get-session";
import { siteHostTag, sitePageTags } from "../sites/get-site";
import { checkName, lockNames } from "./address";
import { checkWebProof, eligibleAddress, proofInstructions } from "./proofs";
import { startPages } from "./start-pages";

type Method = NonNullable<BrandSite["claimProof"]>;
type Claim = { organizationId: string; method: Method; slug: string; email?: string };
const EMAIL_TTL = 10 * MS_PER_MINUTE;
const WEB_TTL = MS_PER_DAY;
const CODE_MIN = 100_000;
const CODE_LIMIT = 1_000_000;
const TOKEN_BYTES = 32;
const REPLY_BYTES = 16;
const MAX_CODES = 5;

function digest(value: string) {
  const secret = getAuthSecret();

  if (!secret) {
    throw new Error("Missing auth secret");
  }

  return createHmac("sha256", secret).update(value).digest("hex");
}

async function claimingUser(input: Claim) {
  const account = await getLearnerSession();

  if (
    !account ||
    account.user.isAnonymous ||
    account.site?.custom ||
    (account.site && account.site.organizationId !== input.organizationId)
  ) {
    return null;
  }

  const userId = account.user.id;

  const session = await prisma.session.findUnique({
    select: { id: true },
    where: {
      expiresAt: { gt: new Date() },
      id: account.session.id,
      impersonatedBy: null,
      user: { OR: [{ banned: false }, { banned: null }], isAnonymous: false },
      userId,
    },
  });

  return session ? userId : null;
}

async function claimContext(input: Claim) {
  const userId = await claimingUser(input);

  if (!userId) {
    return null;
  }

  const { organizationId, method, slug } = input;

  const row = await prisma.brandSite.findUnique({
    include: { organization: true },
    where: {
      organizationId,
      removedAt: null,
      state: { in: ["ready", "needsProof", "unreadable"] },
    },
  });

  const domain = row?.organization.domain;

  if (!row || !domain || !["email", "file", "tag", "dns"].includes(method)) {
    return null;
  }

  const email = input.email?.trim().toLowerCase();

  if (
    method === "email" &&
    (!email || !eligibleAddress({ domain, email }) || row.state !== "ready")
  ) {
    return null;
  }

  if (
    row.claimedAt &&
    (row.claimProof !== "email" || method === "email" || slug !== row.organization.slug)
  ) {
    return null;
  }

  const prefix = `brand-claim:${userId}:${method}:`;

  const identifier =
    prefix + digest(JSON.stringify([organizationId, domain, slug, email, row.claimedAt]));

  return { domain, email, identifier, prefix, row, userId };
}

export async function beginBrandClaim(input: Claim) {
  const context = await claimContext(input);

  if (!context) {
    return { status: "refused" as const };
  }

  const { domain, email, identifier, prefix, userId } = context;
  const { method, organizationId, slug } = input;
  const availability = await checkName({ organizationId, slug, tx: prisma });

  if (availability !== "available") {
    return { status: availability };
  }

  const token =
    method === "email"
      ? String(randomInt(CODE_MIN, CODE_LIMIT))
      : randomBytes(TOKEN_BYTES).toString("base64url");

  const expiresAt = new Date(Date.now() + (method === "email" ? EMAIL_TTL : WEB_TTL));

  const proof = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM users WHERE id=${userId}::uuid FOR UPDATE`;

    const active = await tx.verification.count({
      where: { expiresAt: { gt: new Date() }, identifier: { startsWith: prefix } },
    });

    if (active >= MAX_CODES) {
      return null;
    }

    return tx.verification.create({
      data: { expiresAt, identifier, value: digest(identifier + token) },
    });
  });

  if (!proof) {
    return { status: "limited" as const };
  }

  if (method === "email" && email) {
    const { error } = await sendEmail({
      replyTo: `claim-${randomBytes(REPLY_BYTES).toString("hex")}@zoonk.com`,
      subject: `Claim ${domain} on Zoonk`,
      textBody: `Enter ${token} to claim ${domain} on Zoonk. The code expires in 10 minutes. Never share it. If you didn't request it, ignore this email.`,
      to: email,
    });

    if (error) {
      throw error;
    }

    return { expiresAt, id: proof.id, status: "sent" as const };
  }

  return {
    expiresAt,
    id: proof.id,
    record: proofInstructions({ domain, method, token }),
    status: "proof" as const,
    token,
  };
}

export async function finishBrandClaim(input: Claim & { id: string; token: string }) {
  const context = await claimContext(input);

  if (!context) {
    return { status: "refused" as const };
  }

  const { domain, identifier, row, userId } = context;
  const { id, method, organizationId, slug, token } = input;

  const proof = await prisma.verification.findFirst({
    where: { expiresAt: { gt: new Date() }, id, identifier },
  });

  if (!proof) {
    return { status: "expired" as const };
  }

  if (method === "email") {
    const attempt = await prisma.verification.updateMany({
      data: { value: "spent" },
      where: { expiresAt: { gt: new Date() }, id, identifier, value: proof.value },
    });

    if (!attempt.count) {
      return { status: "expired" as const };
    }
  }

  if (proof.value !== digest(identifier + token)) {
    return { status: "refused" as const };
  }

  if (method !== "email") {
    const verified = await safeAsync(() => checkWebProof({ domain, method, token }));

    if (!verified.data) {
      return { status: "pending" as const };
    }
  }

  const result = await prisma.$transaction(async (tx) => {
    await lockNames(tx);
    await lockBrandProducts(tx, organizationId);

    const fresh = await tx.brandSite.findUnique({
      where: {
        claimedAt: row.claimedAt,
        organization: { domain },
        organizationId,
        removedAt: null,
        state: row.state,
      },
    });

    if (!fresh) {
      return { status: "taken" as const };
    }

    const available = await checkName({ organizationId, slug, tx });

    if (available !== "available") {
      return { status: available };
    }

    const consumed = await tx.verification.deleteMany({
      where: {
        expiresAt: { gt: new Date() },
        id,
        identifier,
        value: method === "email" ? "spent" : proof.value,
      },
    });

    if (!consumed.count) {
      return { status: "expired" as const };
    }

    if (fresh.claimedAt) {
      const [people, subscriptions, documents, invites, members, tickets] = await Promise.all([
        tx.brandPerson.count({ where: { organizationId } }),
        tx.subscription.count({ where: { referenceId: organizationId } }),
        tx.brandDocument.count({ where: { organizationId } }),
        tx.invitation.count({ where: { organizationId } }),
        tx.member.count({ where: { organizationId } }),
        tx.brandProblem.count({ where: { organizationId, ticketCount: { gt: 0 } } }),
      ]);

      if (people || subscriptions || documents || invites || tickets || members !== 1) {
        return { status: "disputed" as const };
      }

      await tx.member.deleteMany({ where: { organizationId } });
    }

    const needsPage = fresh.state === "needsProof";
    await tx.organization.update({ data: { slug }, where: { id: organizationId } });
    await tx.member.create({ data: { organizationId, role: "owner", userId } });

    await tx.brandSite.update({
      data: {
        claimProof: method,
        claimedAt: new Date(),
        state: needsPage ? "reading" : fresh.state,
      },
      where: { organizationId },
    });

    return {
      job: needsPage ? { language: fresh.languages[0] ?? "en", organizationId } : null,
      slug,
      status: "claimed" as const,
    };
  });

  if (result.status === "claimed") {
    revalidateCourseContent([
      ...sitePageTags(organizationId),
      siteHostTag(`${slug}.zoonk.app`),
      siteHostTag(`${row.organization.slug}.zoonk.app`),
    ]);

    if (result.job) {
      await startPages([result.job]);
    }

    if (method === "email") {
      await sendEmail({
        subject: `${domain} was claimed on Zoonk`,
        textBody: `Someone with an email address at ${domain} claimed ${slug}.zoonk.app. If they don't represent your organization, verify your website or contact Zoonk.`,
        to: `postmaster@${domain}`,
      });
    }
  }

  return result;
}
