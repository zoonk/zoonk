import { getActiveSubscription } from "@zoonk/core/auth/subscription";
import { getWebPlusSubscription } from "@zoonk/core/subscriptions/get-web-plus-subscription";
import { safeAsync } from "@zoonk/utils/error";
import { reportFailure } from "@zoonk/utils/logger";
import { getExtracted } from "next-intl/server";
import { unstable_rethrow } from "next/navigation";

async function readPlan<Plan>(read: () => Promise<Plan>) {
  const result = await safeAsync(read);

  if (result.error) {
    // Next's own signals (dynamic rendering, redirects) must keep propagating.
    unstable_rethrow(result.error);
    reportFailure("Couldn't read Plus for the account deletion notice", { error: result.error });
  }

  return result;
}

/**
 * Only a store can end what it sells, so a store's subscriber is told to cancel there. When we
 * can't tell who they are, everyone is told, since a store would keep charging.
 */
export async function DeletionPlusNotice() {
  const t = await getExtracted();

  const [{ data: web }, { data: active, error: activeError }] = await Promise.all([
    readPlan(getWebPlusSubscription),
    readPlan(getActiveSubscription),
  ]);

  return (
    <>
      {web?.status === "ready" && (
        <p>
          {t({
            description: "Shown only to subscribers, in the box that deletes their account.",
            message: "Deleting your account ends Plus right away.",
          })}
        </p>
      )}
      {activeError && (
        <p>
          {t({
            description:
              "In the box that deletes an account, when we couldn't check how the person pays, if they do.",
            message:
              "If you pay for Zoonk through the App Store or Google Play, cancel it there. Deleting your account doesn’t cancel it.",
          })}
        </p>
      )}
      {active?.provider === "apple" && (
        <p>
          {t({
            description: "Shown only to subscribers, in the box that deletes their account.",
            message:
              "Deleting your account doesn’t cancel Plus from the App Store. Cancel it there.",
          })}
        </p>
      )}
      {active?.provider === "google" && (
        <p>
          {t({
            description: "Shown only to subscribers, in the box that deletes their account.",
            message: "Deleting your account doesn’t cancel Plus from Google Play. Cancel it there.",
          })}
        </p>
      )}
    </>
  );
}
