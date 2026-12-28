import { createHmac } from "node:crypto";
import { db, eq, tables } from "@zoonk/db";
import { lockLearner } from "@zoonk/db/learner-writes";
import { getEnvironment } from "@zoonk/utils/environment";
import { getString } from "@zoonk/utils/json";
import { PLUS_PLAN } from "@zoonk/utils/subscription";
import { type GenericEndpointContext } from "better-auth";
import { getActiveSubscriptionQuery } from "./active-subscription";
import { getAuthSecret } from "./auth-secret";
import { issueEarnedCertificates } from "./certificate-issuance";
import { startOwedWork } from "./owed-work";
import { handlePlusGrant } from "./stripe/subscription-events";

export function storeReviewCode({ email, type }: { email: string; type: string }) {
  const code = process.env.STORE_REVIEW_CODE;

  if (type !== "sign-in" || !code || !/^\d{6}$/u.test(code)) {
    return;
  }

  const environment = getEnvironment();

  if (environment === "preview" || environment === "e2e" || !getAuthSecret()) {
    return;
  }

  return email.toLowerCase() === process.env.STORE_REVIEW_EMAIL?.toLowerCase() ? code : undefined;
}

/** A resend after rotation or disabling review must never email a previously stored fixed code. */
export function reviewIdentifier(email: string) {
  const code = storeReviewCode({ email, type: "sign-in" });
  const secret = getAuthSecret();

  if (!code || !secret) {
    return;
  }

  const key = createHmac("sha256", secret).update(code).digest("hex");
  return `sign-in-otp-review:${key}:${email.toLowerCase()}`;
}

export function reviewIdentifierStorage() {
  const email = process.env.STORE_REVIEW_EMAIL?.toLowerCase();
  const stored = email && reviewIdentifier(email);

  if (!stored) {
    return;
  }

  const key = `sign-in-otp-${email}`;

  return {
    default: "plain" as const,
    overrides: {
      [key]: {
        hash: (identifier: string) => Promise.resolve(identifier === key ? stored : identifier),
      },
    },
  };
}

export async function setUpStoreReviewLogin({
  context,
  userId,
}: {
  context: GenericEndpointContext | null;
  userId: string;
}) {
  if (context?.path !== "/sign-in/email-otp") {
    return;
  }

  const email = getString(context.body, "email")?.toLowerCase();

  if (!email || !storeReviewCode({ email, type: "sign-in" })) {
    return;
  }

  const granted = await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    const user = await tx.query.users.findFirst({ where: { id: userId } });

    if (!user?.emailVerified || user.isAnonymous || user.email !== email) {
      return false;
    }

    await tx
      .update(tables.users)
      .set({ analyticsDisabled: true, storeReviewer: true })
      .where(eq(tables.users.id, userId));

    const now = new Date();

    if (await tx.query.subscriptions.findFirst(getActiveSubscriptionQuery({ now, userId }))) {
      return false;
    }

    const identity = { provider: "zoonk" as const, providerSubscriptionId: "store-review" };

    const plan = {
      periodStart: now,
      plan: PLUS_PLAN.name,
      referenceId: userId,
      status: "active",
      userId,
    };

    await tx
      .insert(tables.subscriptions)
      .values({ ...identity, ...plan })
      .onConflictDoUpdate({
        set: { ...plan, canceledAt: null, endedAt: null, periodEnd: null },
        target: [tables.subscriptions.provider, tables.subscriptions.providerSubscriptionId],
      });

    await issueEarnedCertificates(tx, { now, plus: "check", userId });
    await handlePlusGrant(tx, userId);
    return true;
  });

  if (granted) {
    await startOwedWork(userId);
  }
}
