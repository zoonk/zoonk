import { AsyncLocalStorage } from "node:async_hooks";
import { type TransactionClient, db, eq, matching, tables } from "@zoonk/db";
import { anonymizeLearnerRecords } from "@zoonk/db/anonymous-records";
import { lockLearner } from "@zoonk/db/learner-writes";
import { normalizeEmailAddress } from "@zoonk/utils/string";
import { leaveCompanies } from "./leave-companies";
import { revokeStoredAppleAuthorization } from "./providers/apple-revocation";
import { reviewIdentifier } from "./store-review";
import { stripeClient } from "./stripe/client";

type DeletedUser = { email: string; emailVerified: boolean; id: string };

type OweClosedPage = (tx: TransactionClient, userId: string) => Promise<void>;

type AccountDeletionCleanup = {
  oweClosedPage: OweClosedPage;
  reportAppleAuthorizationRevocation: (revoked: boolean | null) => void;
};

const accountDeletionCleanup = new AsyncLocalStorage<AccountDeletionCleanup>();

/** Stripe can't cancel these again. */
const ENDED_STATUSES = ["canceled", "incomplete_expired"];

/** Keeping a long-time learner's anonymous records copies all their answers, past the default. */
const ANONYMIZE_TIMEOUT_MS = 60_000;

/**
 * Better Auth ignores `beforeDelete`'s return value, so the request-local channel reports Apple's
 * revocation result. `oweClosedPage` records, as the page closes, what the apps showing it must drop.
 */
export async function captureAccountDeletionCleanup<Result>({
  operation,
  oweClosedPage,
}: {
  operation: () => Promise<Result>;
  oweClosedPage: OweClosedPage;
}) {
  const appleRevocation = Promise.withResolvers<boolean | null>();

  const result = await accountDeletionCleanup.run(
    { oweClosedPage, reportAppleAuthorizationRevocation: appleRevocation.resolve },
    operation,
  );

  return { appleAuthorizationRevoked: await appleRevocation.promise, result };
}

/** Sign in with Apple requires revoking the token when a user deletes their account. */
async function revokeAppleAuthorizations(userId: string) {
  const accounts = await db.query.accounts.findMany({ where: { providerId: "apple", userId } });

  if (accounts.length === 0) {
    return null;
  }

  const revocationResults = await Promise.all(
    accounts.map(({ idToken, refreshToken }) =>
      revokeStoredAppleAuthorization({ idToken, refreshToken }),
    ),
  );

  return revocationResults.every(Boolean);
}

/** Exact identifiers only: broad matching could remove another user's pending code. */
function getEmailOTPIdentifiers(email: string) {
  const normalizedEmail = email.toLowerCase();
  const review = reviewIdentifier(normalizedEmail);

  return [
    `email-verification-otp-${normalizedEmail}`,
    `sign-in-otp-${normalizedEmail}`,
    `forget-password-otp-${normalizedEmail}`,
    ...(review ? [review] : []),
  ];
}

/**
 * What the learner's study teaches everyone is kept anonymously, and their feedback without their
 * email. A verified address's newsletter row goes too, since one typed on the blog has no account
 * link; an unverified address may be someone else's. Idempotent, so a later Better Auth failure can be retried.
 */
/** Its row outlives the account until the daily sweep has detached it, or nobody could connect it again. */
async function leaveDomain(transaction: TransactionClient, userId: string) {
  await transaction
    .update(tables.siteDomains)
    .set({ removeOwedAt: new Date(), userId: null, verifiedAt: null })
    .where(eq(tables.siteDomains.userId, userId));
}

async function deleteLocalUserDependencies({
  email,
  emailVerified,
  userId,
}: {
  email: string;
  emailVerified: boolean;
  userId: string;
}) {
  await Promise.all([
    db.delete(tables.subscriptions).where(eq(tables.subscriptions.referenceId, userId)),
    db
      .delete(tables.newsletterSubscribers)
      .where(
        matching.newsletterSubscribers(
          emailVerified ? { email: normalizeEmailAddress(email) } : { userId },
        ),
      ),
    // An unproved address may be someone else's, whose invitation still stands.
    ...(emailVerified
      ? [
          db
            .delete(tables.invitations)
            .where(eq(tables.invitations.email, normalizeEmailAddress(email))),
        ]
      : []),
    db
      .delete(tables.verifications)
      .where(matching.verifications({ identifier: { in: getEmailOTPIdentifiers(email) } })),
    db.transaction(
      async (transaction) => {
        await leaveCompanies(transaction, userId);
        await leaveDomain(transaction, userId);
        await anonymizeLearnerRecords({ emails: [email], transaction, userIds: [userId] });
      },
      { timeoutMs: ANONYMIZE_TIMEOUT_MS },
    ),
  ]);
}

export function isAccountDeletionCleanupReady(): boolean {
  return accountDeletionCleanup.getStore() !== undefined;
}

/**
 * App Store and Google Play don't let a server cancel a user's purchase, so only Stripe is canceled
 * here.
 */
async function cancelStripeSubscriptions(userId: string) {
  const subscriptions = await db.query.subscriptions.findMany({
    where: {
      provider: "stripe",
      referenceId: userId,
      status: { notIn: [...ENDED_STATUSES] },
      stripeSubscriptionId: { isNotNull: true },
    },
  });

  const subscriptionIds = subscriptions
    .map(({ stripeSubscriptionId }) => stripeSubscriptionId)
    .filter((subscriptionId): subscriptionId is string => Boolean(subscriptionId));

  await Promise.all(
    subscriptionIds.map((subscriptionId) => stripeClient.subscriptions.cancel(subscriptionId)),
  );
}

/** Nobody reads their page while its pictures and rows go. */
async function closePage(userId: string): Promise<void> {
  await db.transaction(async (tx) => {
    await lockLearner(tx, { userId });
    await accountDeletionCleanup.getStore()?.oweClosedPage(tx, userId);

    await tx
      .update(tables.profiles)
      .set({ publishedAt: null })
      .where(eq(tables.profiles.userId, userId));
  });
}

export async function deleteUserDependenciesBeforeAuthDelete(user: DeletedUser) {
  const { deletePagePictures, deleteUserBlobs } = await import("./user-blobs");
  const cleanup = accountDeletionCleanup.getStore();

  // First, before anything that can't be undone, so a failure stops the deletion and a retry finishes it.
  await closePage(user.id);
  await Promise.all([deleteUserBlobs(user.id), deletePagePictures(user.id)]);

  const appleAuthorizationRevoked = await revokeAppleAuthorizations(user.id);
  cleanup?.reportAppleAuthorizationRevocation(appleAuthorizationRevoked);

  await cancelStripeSubscriptions(user.id);

  await deleteLocalUserDependencies({
    email: user.email,
    emailVerified: user.emailVerified,
    userId: user.id,
  });
}
