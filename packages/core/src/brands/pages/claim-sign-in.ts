import "server-only";
import { signInProvenEmail } from "@zoonk/auth/proven-email-session";
import { type TransactionClient, db, foundRow, matching, tables } from "@zoonk/db";
import { headers } from "next/headers";
import { lockNames } from "./address";
import { codeOf, newNonce } from "./claim-code";
import {
  EMAIL_TTL,
  SPENT,
  countMailedCode,
  findClaimable,
  mailClaimCode,
  readClaimant,
  spend,
} from "./claim-proof";

/**
 * Claiming a page with no account: one code, to one work address, both signs its owner in and proves
 * they're from the company. It's the claim's own code, not a sign-in code, since any address at the
 * domain would do and sign-in codes are short, tried three times and mailed without a daily limit.
 *
 * Entering it is the only thing that writes a proof, for that session alone. The claim itself waits
 * for a press on the company's page, which uses the proof up.
 */

const CODE_PREFIX = "brand-claim-visitor:";

function codeIdentifier({ email, organizationId }: { email: string; organizationId: string }) {
  return `${CODE_PREFIX}${organizationId}:${email}`;
}

function readIdentifier(identifier: string) {
  const [organizationId = "", ...email] = identifier.slice(CODE_PREFIX.length).split(":");
  return { email: email.join(":"), organizationId };
}

function proofIdentifier({
  organizationId,
  sessionId,
}: {
  organizationId: string;
  sessionId: string;
}) {
  return `brand-claim-proven:${sessionId}:${organizationId}`;
}

function codeExpiry() {
  return new Date(Date.now() + EMAIL_TTL);
}

/** Mails a visitor their code. The caller checked that this address may claim the page. */
export async function mailVisitorCode({
  domain,
  email,
  organizationId,
}: {
  domain: string;
  email: string;
  organizationId: string;
}) {
  const code = { identifier: codeIdentifier({ email, organizationId }), value: newNonce() };

  const row = await db.transaction(async (tx) => {
    await lockNames(tx);

    return (await countMailedCode(tx, { asker: "visitor", domain }))
      ? tx
          .insert(tables.verifications)
          .values({ ...code, expiresAt: codeExpiry() })
          .returning()
          .then(foundRow)
      : null;
  });

  if (!row) {
    return { status: "mailLimited" } as const;
  }

  await mailClaimCode({ code: codeOf(row), domain, email, signsIn: true });
  return { id: row.id, status: "signIn" } as const;
}

function findCode(tx: TransactionClient, id: string) {
  return tx.query.verifications
    .findFirst({ where: { id, identifier: { like: `${CODE_PREFIX}%` } } })
    .then((row) => row ?? null);
}

/** The address a code went to, for whoever holds its id: only the browser that asked for it. */
export async function getClaimCodeEmail(id: string): Promise<string | null> {
  const row = await findCode(db, id);
  return row && readIdentifier(row.identifier).email;
}

/** Mails the same code again while it can still be used, or a new one in its place. */
export async function resendClaimCode(id: string): Promise<"gone" | "limited" | "sent"> {
  const asked = await findCode(db, id);

  if (!asked) {
    return "gone";
  }

  const { email, organizationId } = readIdentifier(asked.identifier);
  const page = await findClaimable({ email, method: "email", organizationId, userId: null });

  if (page.status !== "ready") {
    return "gone";
  }

  const sent = await db.transaction(async (tx) => {
    await lockNames(tx);
    const row = await findCode(tx, id);

    if (!row) {
      return "gone" as const;
    }

    if (!(await countMailedCode(tx, { asker: "visitor", domain: page.domain }))) {
      return "limited" as const;
    }

    const works = row.value !== SPENT && row.expiresAt > new Date();
    const value = works ? row.value : newNonce();

    const count =
      (
        await tx
          .update(tables.verifications)
          .set({ expiresAt: codeExpiry(), value })
          .where(matching.verifications({ id, value: row.value }))
      ).rowCount ?? 0;

    return count > 0 ? { ...row, value } : ("gone" as const);
  });

  if (typeof sent === "string") {
    return sent;
  }

  await mailClaimCode({ code: codeOf(sent), domain: page.domain, email, signsIn: true });
  return "sent";
}

/** The account this browser already has on zoonk.com keeps the page, so nobody gets a second one. */
async function findCurrentSession(request: Headers): Promise<string | null> {
  const { auth } = await import("@zoonk/auth");

  const account = await auth.api.getSession({
    headers: request,
    query: { disableCookieCache: true },
  });

  return account && !account.user.isAnonymous ? account.session.id : null;
}

/** Signs in whoever enters the code we mailed, and keeps that they did for this session's claim. */
export async function enterClaimCode({
  code,
  id,
}: {
  code: string;
  id: string;
}): Promise<"expired" | "refused" | "signedIn"> {
  const row = await db.query.verifications.findFirst({
    where: {
      expiresAt: { gt: new Date() },
      id,
      identifier: { like: `${CODE_PREFIX}%` },
      value: { ne: SPENT },
    },
  });

  if (!row || !(await spend(row))) {
    return "expired";
  }

  if (code !== codeOf(row)) {
    return "refused";
  }

  const { email, organizationId } = readIdentifier(row.identifier);
  const request = await headers();

  const sessionId =
    (await findCurrentSession(request)) ??
    (await signInProvenEmail({ email, headers: request })).sessionId;

  await db
    .insert(tables.verifications)
    .values({
      expiresAt: codeExpiry(),
      identifier: proofIdentifier({ organizationId, sessionId }),
      value: email,
    });

  return "signedIn";
}

/** What this session proved with a code and hasn't used yet. */
export async function findProof(organizationId: string) {
  const claimant = await readClaimant(organizationId);

  if (claimant.status !== "account") {
    return null;
  }

  const { sessionId } = claimant;

  const row = await db.query.verifications.findFirst({
    orderBy: { createdAt: "desc" },
    where: {
      expiresAt: { gt: new Date() },
      identifier: proofIdentifier({ organizationId, sessionId }),
    },
  });

  return row && { claimant, email: row.value, id: row.id, identifier: row.identifier };
}

/** Who the page would go to: whoever is logged in at its address, on its team or not. */
export async function getClaimAccount(organizationId: string) {
  "use cache: private";

  const claimant = await readClaimant(organizationId);

  return claimant.status === "account"
    ? db.query.users
        .findFirst({ columns: { email: true, name: true }, where: { id: claimant.userId } })
        .then(foundRow)
    : null;
}

/** The work address this session has just proved for this company's page, or null. */
export async function getProvenEmail(organizationId: string): Promise<string | null> {
  "use cache: private";

  const proof = await findProof(organizationId);
  return proof?.email ?? null;
}
