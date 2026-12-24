import { AsyncLocalStorage } from "node:async_hooks";
import { and, prisma } from "@zoonk/db";
import { anonymizeLearnerRecords } from "@zoonk/db/anonymous-records";
import { normalizeEmailAddress } from "@zoonk/utils/string";
import { revokeStoredAppleAuthorization } from "./providers/apple-revocation";
import { reviewIdentifier } from "./store-review";
import { stripeClient } from "./stripe/client";

type DeletedUser = { email: string; emailVerified: boolean; id: string };

type AccountDeletionCleanup = {
  reportAppleAuthorizationRevocation: (revoked: boolean | null) => void;
};

const accountDeletionCleanup = new AsyncLocalStorage<AccountDeletionCleanup>();

/** Stripe can't cancel these again. */
const ENDED_STATUSES = ["canceled", "incomplete_expired"];

/** Keeping a long-time learner's anonymous records copies all their answers, past the default. */
const ANONYMIZE_TIMEOUT_MS = 60_000;

/**
 * Better Auth ignores `beforeDelete`'s return value, so the request-local channel reports Apple's
 * revocation result.
 */
export async function captureAccountDeletionCleanup<Result>({
  operation,
}: {
  operation: () => Promise<Result>;
}) {
  const appleRevocation = Promise.withResolvers<boolean | null>();

  const result = await accountDeletionCleanup.run(
    { reportAppleAuthorizationRevocation: appleRevocation.resolve },
    operation,
  );

  return { appleAuthorizationRevoked: await appleRevocation.promise, result };
}

/** Sign in with Apple requires revoking the token when a user deletes their account. */
async function revokeAppleAuthorizations(userId: string) {
  const accounts = await prisma.orm.public.Account.where({ providerId: "apple", userId }).all();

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
    prisma.orm.public.Subscription.where({ referenceId: userId }).deleteAndCount(),
    (emailVerified
      ? prisma.orm.public.NewsletterSubscriber.where({ email: normalizeEmailAddress(email) })
      : prisma.orm.public.NewsletterSubscriber.where({ userId })
    ).deleteAndCount(),
    // An unproved address may be someone else's, whose invitation still stands.
    ...(emailVerified
      ? [
          prisma.orm.public.Invitation.where({
            email: normalizeEmailAddress(email),
          }).deleteAndCount(),
        ]
      : []),
    prisma.orm.public.Verification.where((row) =>
      row.identifier.in(getEmailOTPIdentifiers(email)),
    ).deleteAndCount(),
    prisma.transaction(
      (transaction) => anonymizeLearnerRecords({ emails: [email], transaction, userIds: [userId] }),
      { timeout: ANONYMIZE_TIMEOUT_MS },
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
  const subscriptions = await prisma.orm.public.Subscription.where((row) =>
    and(
      row.provider.eq("stripe"),
      row.referenceId.eq(userId),
      row.status.notIn(ENDED_STATUSES),
      row.stripeSubscriptionId.isNotNull(),
    ),
  ).all();

  const subscriptionIds = subscriptions
    .map(({ stripeSubscriptionId }) => stripeSubscriptionId)
    .filter((subscriptionId): subscriptionId is string => Boolean(subscriptionId));

  await Promise.all(
    subscriptionIds.map((subscriptionId) => stripeClient.subscriptions.cancel(subscriptionId)),
  );
}

export async function deleteUserDependenciesBeforeAuthDelete(user: DeletedUser) {
  const { deleteUserBlobs } = await import("./user-blobs");
  const cleanup = accountDeletionCleanup.getStore();

  // First, before anything that can't be undone, so a failure stops the deletion and a retry finishes it.
  await deleteUserBlobs(user.id);

  const appleAuthorizationRevoked = await revokeAppleAuthorizations(user.id);
  cleanup?.reportAppleAuthorizationRevocation(appleAuthorizationRevoked);

  await cancelStripeSubscriptions(user.id);

  await deleteLocalUserDependencies({
    email: user.email,
    emailVerified: user.emailVerified,
    userId: user.id,
  });
}
