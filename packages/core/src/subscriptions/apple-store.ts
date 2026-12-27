import {
  type Environment,
  type JWSRenewalInfoDecodedPayload,
  type JWSTransactionDecodedPayload,
  type LastTransactionsItem,
  NotificationTypeV2,
  type SignedDataVerifier,
  VerificationException,
  VerificationStatus,
} from "@apple/app-store-server-library";
import { MS_PER_MINUTE } from "@zoonk/utils/date";
import { getAppStoreServerClient, getSignedDataVerifier } from "./apple-store-config";
import { createVerifiedAppleSubscription, getRequiredDate } from "./apple-store-payload";
import { AppleSubscriptionError } from "./apple-subscription-error";

function toAppleSubscriptionError(error: unknown) {
  if (error instanceof AppleSubscriptionError) {
    return error;
  }

  if (error instanceof VerificationException) {
    const reason =
      error.status === VerificationStatus.RETRYABLE_VERIFICATION_FAILURE
        ? "unavailable"
        : "invalidTransaction";

    return new AppleSubscriptionError(reason, { cause: error });
  }

  return new AppleSubscriptionError("unavailable", { cause: error });
}

function findCurrentTransaction({
  originalTransactionId,
  transactions,
}: {
  originalTransactionId: string;
  transactions: LastTransactionsItem[];
}) {
  return transactions.find((item) => item.originalTransactionId === originalTransactionId) ?? null;
}

function getEventSignedDate({
  renewalInfo,
  transaction,
}: {
  renewalInfo: JWSRenewalInfoDecodedPayload;
  transaction: JWSTransactionDecodedPayload;
}) {
  const transactionSignedDate = getRequiredDate(transaction.signedDate);
  const renewalSignedDate = getRequiredDate(renewalInfo.signedDate);
  return transactionSignedDate > renewalSignedDate ? transactionSignedDate : renewalSignedDate;
}

function doesNotChangeSubscriptionEntitlement(
  notificationType: NotificationTypeV2 | string | undefined,
) {
  return (
    notificationType === NotificationTypeV2.CONSUMPTION_REQUEST ||
    notificationType === NotificationTypeV2.REFUND_DECLINED
  );
}

/** A refund can re-sign an older renewal, so live environments must resolve Apple's current subscription chain before changing access. */
async function getCurrentSubscription({
  environment,
  originalTransactionId,
  transactionId,
  verifier,
}: {
  environment: Environment;
  originalTransactionId: string;
  transactionId: string;
  verifier: SignedDataVerifier;
}) {
  const client = getAppStoreServerClient(environment);

  if (!client) {
    return null;
  }

  const response = await client.getAllSubscriptionStatuses(transactionId);
  const transactions = (response.data ?? []).flatMap((group) => group.lastTransactions ?? []);
  const current = findCurrentTransaction({ originalTransactionId, transactions });

  if (!current?.signedTransactionInfo || !current.signedRenewalInfo) {
    throw new AppleSubscriptionError("unavailable");
  }

  const [transaction, renewalInfo] = await Promise.all([
    verifier.verifyAndDecodeTransaction(current.signedTransactionInfo),
    verifier.verifyAndDecodeRenewalInfo(current.signedRenewalInfo),
  ]);

  if (transaction.originalTransactionId !== originalTransactionId) {
    throw new AppleSubscriptionError("invalidTransaction");
  }

  return createVerifiedAppleSubscription({
    eventId: null,
    eventSignedDate: getEventSignedDate({ renewalInfo, transaction }),
    renewalInfo,
    status: current.status,
    transaction,
  });
}

/** Verifies native JWS data, then asks Apple for the current chain so an older refund cannot revoke a newer renewal. */
export async function getAppleSubscriptionFromTransaction({
  signedTransaction,
}: {
  signedTransaction: string;
}) {
  try {
    const { environment, verifier } = getSignedDataVerifier({
      kind: "transaction",
      signedData: signedTransaction,
    });

    const transaction = await verifier.verifyAndDecodeTransaction(signedTransaction);
    const originalTransactionId = transaction.originalTransactionId;
    const transactionId = transaction.transactionId;

    if (!originalTransactionId || !transactionId) {
      throw new AppleSubscriptionError("invalidTransaction");
    }

    const currentSubscription = await getCurrentSubscription({
      environment,
      originalTransactionId,
      transactionId,
      verifier,
    });

    return (
      currentSubscription ??
      createVerifiedAppleSubscription({
        eventId: null,
        eventSignedDate: getRequiredDate(transaction.signedDate),
        renewalInfo: null,
        status: undefined,
        transaction,
      })
    );
  } catch (error) {
    throw toAppleSubscriptionError(error);
  }
}

/** Verifies a V2 notification and resolves its current chain before returning an entitlement-changing snapshot. */
export async function getAppleSubscriptionFromNotification({
  signedPayload,
}: {
  signedPayload: string;
}) {
  try {
    const { environment, verifier } = getSignedDataVerifier({
      kind: "notification",
      signedData: signedPayload,
    });

    const notification = await verifier.verifyAndDecodeNotification(signedPayload);

    if (
      notification.notificationType === NotificationTypeV2.TEST ||
      doesNotChangeSubscriptionEntitlement(notification.notificationType)
    ) {
      return null;
    }

    const signedTransaction = notification.data?.signedTransactionInfo;

    if (!signedTransaction) {
      return null;
    }

    const signedRenewalInfo = notification.data?.signedRenewalInfo;

    const [transaction, renewalInfo] = await Promise.all([
      verifier.verifyAndDecodeTransaction(signedTransaction),
      signedRenewalInfo
        ? verifier.verifyAndDecodeRenewalInfo(signedRenewalInfo)
        : Promise.resolve(null),
    ]);

    if (!notification.notificationUUID) {
      throw new AppleSubscriptionError("invalidTransaction");
    }

    const eventSignedDate = getRequiredDate(notification.signedDate);

    // Kept as the subscription's latest event, a later date would hide every renewal and refund until it.
    if (eventSignedDate.getTime() > Date.now() + MS_PER_MINUTE) {
      throw new AppleSubscriptionError("invalidTransaction");
    }

    const notificationSubscription = createVerifiedAppleSubscription({
      eventId: notification.notificationUUID,
      eventSignedDate,
      renewalInfo,
      status: notification.data?.status,
      transaction,
    });

    const currentSubscription = await getCurrentSubscription({
      environment,
      originalTransactionId: notificationSubscription.originalTransactionId,
      transactionId: notificationSubscription.transactionId,
      verifier,
    });

    return currentSubscription
      ? { ...currentSubscription, eventId: notification.notificationUUID, eventSignedDate }
      : notificationSubscription;
  } catch (error) {
    throw toAppleSubscriptionError(error);
  }
}
