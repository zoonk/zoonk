import {
  ACTIVE_SUBSCRIPTION_STATUSES,
  getActiveSubscriptionQuery,
} from "@zoonk/auth/active-subscription";
import { issueEarnedCertificates } from "@zoonk/auth/certificate-issuance";
import { readStorePurchaseLocale } from "@zoonk/auth/stripe/duplicate-plus-emails";
import {
  type Filter,
  type Subscription,
  type TransactionClient,
  db,
  foundRow,
  isUniqueConstraintError,
  matching,
  tables,
} from "@zoonk/db";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { revalidateCacheTags } from "../cache/revalidate-cache-tags";
import { getCertificatesCacheTag, getUserSubscriptionCacheTag } from "../cache/tags";
import { type FollowUp } from "../follow-ups/follow-up-contract";
import { oweFollowUps } from "../follow-ups/owe-follow-ups";
import { unchanged, writeLearnerChange } from "../learner/_utils/write-learner-change";
import { owePlusEnd, owePlusStart } from "./owe-plus-change";
import { StoreSubscriptionChangedError } from "./store-subscription-changed-error";
import { updateSubscriptionVersion } from "./update-subscription-version";

type StoreProvider = "apple" | "google";

/** One store's view of a subscription chain at `providerSignedAt`, owned by `referenceId`. */
export type StoreSubscriptionSnapshot = {
  billingInterval: "month" | "year";
  cancelAt: Date | null;
  cancelAtPeriodEnd: boolean;
  canceledAt: Date | null;
  endedAt: Date | null;
  periodEnd: Date;
  periodStart: Date;
  plan: "plus";
  provider: StoreProvider;
  providerAcknowledged?: boolean;
  providerEnvironment: string;
  providerEventId: string | null;
  providerProductId: string;
  providerSignedAt: Date;
  providerSubscriptionId: string;
  providerTransactionId: string | null;
  referenceId: string;
  status: "active" | "canceled";
};

export class StoreSubscriptionConflictError extends Error {
  /** Whether this chain, or the one it replaced, belongs to another account. */
  readonly chain: "current" | "previous";

  constructor(chain: "current" | "previous" = "current") {
    super("Store subscription belongs to another account");
    this.name = "StoreSubscriptionConflictError";
    this.chain = chain;
  }
}

type ReconcileOptions = {
  /**
   * The row's `providerSignedAt` read before asking a store that signs nothing (Google), or null
   * when there was no row: the snapshot replaces only that version. Without it, signed snapshots
   * (Apple) replace only an older signed time.
   */
  expectedSignedAt?: Date | null;
  /**
   * The chain this one replaced or resubscribed. It must belong to the same account, checked in the
   * grant's own transaction, and it stops granting access on every save of this one.
   */
  previousSubscriptionId?: string | null;
};

type WriteInput = { data: StoreSubscriptionSnapshot & { userId: string }; existing: Subscription };

/**
 * Stores retry notifications and can deliver them out of order, so only a strictly newer
 * snapshot may replace the stored one.
 */
function isStaleSnapshot({ data, existing }: WriteInput) {
  if (data.providerEventId && existing.providerEventId === data.providerEventId) {
    return true;
  }

  return Boolean(existing.providerSignedAt && existing.providerSignedAt >= data.providerSignedAt);
}

/** Preserve the signed-date predicate even when an older external writer races this one. */
async function updateSignedSnapshot(tx: TransactionClient, input: WriteInput) {
  const { data, existing } = input;

  if (isStaleSnapshot(input)) {
    return unchanged(existing);
  }

  const [updated] = await tx
    .update(tables.subscriptions)
    .set(data)
    .where(
      matching.subscriptions({
        OR: [
          { providerSignedAt: { isNull: true } },
          { providerSignedAt: { lt: data.providerSignedAt } },
        ],
        id: existing.id,
      }),
    )
    .returning();

  if (updated) {
    return updated;
  }

  const current = await tx.query.subscriptions.findFirst({ where: { id: existing.id } });
  return unchanged(foundRow(current));
}

function updateReadSnapshot(
  tx: TransactionClient,
  { data, existing, expectedSignedAt }: WriteInput & { expectedSignedAt: Date | null },
) {
  if (!expectedSignedAt) {
    throw new StoreSubscriptionChangedError();
  }

  return updateSubscriptionVersion(tx, { data, id: existing.id, signedAt: expectedSignedAt });
}

/** Ending moves the version on too, so a read that started earlier can't save the row as active. */
function getEndedData({ endedAt, signedAt }: { endedAt: Date; signedAt: Date }) {
  return {
    cancelAt: null,
    cancelAtPeriodEnd: false,
    endedAt,
    providerSignedAt: signedAt,
    status: "canceled",
  };
}

async function endPreviousSubscription({
  previousSubscriptionId,
  snapshot,
  tx,
}: {
  previousSubscriptionId: string;
  snapshot: StoreSubscriptionSnapshot;
  tx: TransactionClient;
}) {
  const previous = await tx.query.subscriptions.findFirst({
    where: { provider: snapshot.provider, providerSubscriptionId: previousSubscriptionId },
  });

  if (!previous) {
    return;
  }

  if (previous.referenceId !== snapshot.referenceId) {
    throw new StoreSubscriptionConflictError("previous");
  }

  await tx
    .update(tables.subscriptions)
    .set(getEndedData({ endedAt: snapshot.periodStart, signedAt: snapshot.providerSignedAt }))
    .where(matching.subscriptions({ endedAt: { isNull: true }, id: previous.id }));
}

function writeSnapshotRow(
  tx: TransactionClient,
  {
    data,
    existing,
    expectedSignedAt,
  }: Omit<WriteInput, "existing"> & {
    existing: Subscription | undefined;
    expectedSignedAt?: Date | null;
  },
) {
  if (!existing) {
    if (expectedSignedAt) {
      throw new StoreSubscriptionChangedError();
    }

    return tx.insert(tables.subscriptions).values(data).returning().then(foundRow);
  }

  if (existing.referenceId !== data.referenceId) {
    throw new StoreSubscriptionConflictError();
  }

  return expectedSignedAt === undefined
    ? updateSignedSnapshot(tx, { data, existing })
    : updateReadSnapshot(tx, { data, existing, expectedSignedAt });
}

/**
 * A store charges before we hear of its purchase, so Plus bought elsewhere meanwhile is settled
 * after the save: website Plus ends with a refund, and a second store's is the learner's to
 * cancel. Read in the save's own transaction, which holds the learner's lock, so of two store
 * chains saved at once only the later one asks.
 */
async function findPlusSettlements(
  tx: TransactionClient,
  { chain, existing }: { chain: Subscription | undefined; existing: Subscription | undefined },
): Promise<FollowUp[]> {
  if (!chain || !isActiveStoreSubscription(chain)) {
    // A store says a period ran out only after it did, so this asks what we had saved, not the clock.
    if (existing && isOpen(existing)) {
      await owePlusEnd(tx, existing.referenceId);
    }

    return [];
  }

  const startsPlus = !existing || !isActiveStoreSubscription(existing);

  if (startsPlus) {
    await owePlusStart(tx, chain.referenceId);
  }

  const { orderBy, where } = getActiveSubscriptionQuery({
    now: new Date(),
    userId: chain.referenceId,
  });

  // A website checkout can complete after this save; once the learner is a Stripe customer, the
  // settlement asks Stripe rather than our copy, which its webhook may not have written yet.
  const [webCheckout, otherStorePlus] = await Promise.all([
    tx.query.subscriptions.findFirst({
      where: { provider: "stripe", referenceId: chain.referenceId },
    }),
    startsPlus
      ? tx.query.subscriptions.findFirst({
          orderBy,
          where: { ...where, id: { ne: chain.id }, provider: { in: ["apple", "google"] } },
        })
      : null,
  ]);

  const endWebPlus: FollowUp[] = webCheckout ? [{ input: {}, kind: "endWebPlusBesideStore" }] : [];

  const askToCancel: FollowUp[] = otherStorePlus
    ? [
        {
          input: {
            locale: await readStorePurchaseLocale(),
            store: chain.provider === "google" ? "google" : "apple",
            subscriptionId: chain.id,
          },
          kind: "askToCancelSecondStorePlus",
        },
      ]
    : [];

  return [...endWebPlus, ...askToCancel];
}

/** A snapshot and its entitlement/input markers commit together, including first delivery. */
function writeSnapshot(
  snapshot: StoreSubscriptionSnapshot,
  { expectedSignedAt, previousSubscriptionId }: ReconcileOptions,
) {
  const data = { ...snapshot, userId: snapshot.referenceId };

  const chainKey = {
    provider: snapshot.provider,
    providerSubscriptionId: snapshot.providerSubscriptionId,
  } satisfies Filter<"subscriptions">;

  return writeLearnerChange({ planInputs: true, userId: snapshot.referenceId }, async (tx) => {
    const existing = await tx.query.subscriptions.findFirst({ where: chainKey });
    const written = await writeSnapshotRow(tx, { data, existing, expectedSignedAt });

    if (previousSubscriptionId) {
      await endPreviousSubscription({ previousSubscriptionId, snapshot, tx });
    }

    await oweFollowUps({
      db: tx,
      followUps: await findPlusSettlements(tx, {
        chain: await tx.query.subscriptions.findFirst({ where: chainKey }),
        existing,
      }),
      userId: snapshot.referenceId,
    });

    await issueEarnedCertificates(tx, {
      now: new Date(),
      plus: "check",
      userId: snapshot.referenceId,
    });

    return written;
  });
}

export async function findStoreSubscription({
  provider,
  providerSubscriptionId,
}: {
  provider: StoreProvider;
  providerSubscriptionId: string;
}) {
  return db.query.subscriptions
    .findFirst({ where: { provider, providerSubscriptionId } })
    .then((row) => row ?? null);
}

/**
 * Who a notification's chain belongs to: a known chain keeps its owner, and a first delivery may
 * create a row only for the account the store names, while that user still exists.
 */
export async function findNotificationOwner({
  accountId,
  existingReferenceId,
}: {
  accountId: string | null;
  existingReferenceId: string | null;
}) {
  if (existingReferenceId) {
    return existingReferenceId;
  }

  if (!accountId || !uuidSchema().safeParse(accountId).success) {
    return null;
  }

  const user = await db.query.users.findFirst({ where: { id: accountId } });
  return user?.id ?? null;
}

/** Ends a chain the store no longer reports, unless another save changed it since it was read. */
export async function endStoreSubscription(subscription: Subscription) {
  const endedAt = new Date();

  const ended = await writeLearnerChange(
    { planInputs: true, userId: subscription.referenceId },
    async (tx) => {
      const saved = await updateSubscriptionVersion(tx, {
        data: getEndedData({ endedAt, signedAt: endedAt }),
        id: subscription.id,
        signedAt: subscription.providerSignedAt,
      });

      await owePlusEnd(tx, subscription.referenceId);
      return saved;
    },
  );

  revalidateCacheTags([getUserSubscriptionCacheTag(subscription.referenceId)]);
  return ended;
}

/** Persists one ordered store snapshot and expires every cached entitlement derived from it. */
export async function reconcileStoreSubscription(
  snapshot: StoreSubscriptionSnapshot,
  options: ReconcileOptions = {},
) {
  const subscription = await writeSnapshot(snapshot, options).catch((error: unknown) => {
    if (!isUniqueConstraintError(error)) {
      throw error;
    }

    /** A different account can race the provider-chain key: retry after the losing tx rolled back. */
    return writeSnapshot(snapshot, options);
  });

  revalidateCacheTags([
    getCertificatesCacheTag(snapshot.referenceId),
    getUserSubscriptionCacheTag(snapshot.referenceId),
  ]);

  return subscription;
}

function isOpen({ endedAt, status }: Subscription): boolean {
  return endedAt === null && status !== null && ACTIVE_SUBSCRIPTION_STATUSES.includes(status);
}

/**
 * Whether a reconciled store row grants access now. Apple's lapses at its period end; Google keeps
 * a renewing subscription through its renewal (and the silent grace after a failed payment) until
 * a read of it says otherwise (`checkGooglePlayRenewal`), and a canceled one until its period ends.
 */
export function isActiveStoreSubscription(subscription: Subscription, now = new Date()) {
  const isRenewingGooglePlay =
    subscription.provider === "google" && !subscription.cancelAtPeriodEnd;

  return Boolean(
    isOpen(subscription) &&
    (isRenewingGooglePlay || (subscription.periodEnd && subscription.periodEnd > now)),
  );
}
