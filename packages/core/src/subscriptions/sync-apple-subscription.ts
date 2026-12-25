import { getSession } from "../users/get-session";
import { getAppleSubscriptionProduct } from "./apple-products";
import { getAppleSubscriptionFromTransaction } from "./apple-store";
import { AppleSubscriptionError } from "./apple-subscription-error";
import { reconcileAppleSubscription } from "./reconcile-apple-subscription";
import { isActiveStoreSubscription } from "./reconcile-store-subscription";

/** Requires sign-in and a matching signed appAccountToken before granting access. */
export async function syncCurrentUserAppleSubscription({
  signedTransaction,
}: {
  signedTransaction: string;
}) {
  const session = await getSession();

  if (!session) {
    throw new AppleSubscriptionError("unauthorized");
  }

  const verifiedSubscription = await getAppleSubscriptionFromTransaction({ signedTransaction });

  if (verifiedSubscription.accountToken?.toLowerCase() !== session.user.id.toLowerCase()) {
    throw new AppleSubscriptionError("accountMismatch");
  }

  const product = getAppleSubscriptionProduct(verifiedSubscription.productId);

  if (!product) {
    throw new AppleSubscriptionError("invalidProduct");
  }

  const subscription = await reconcileAppleSubscription({
    product,
    referenceId: session.user.id,
    verifiedSubscription,
  });

  return { isActive: isActiveStoreSubscription(subscription), subscription };
}
