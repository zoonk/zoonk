"use client";

import { closeChangesAction } from "@/lib/dashboard/change-actions";
import { ReviewBar } from "@zoonk/review/review-bar";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { untilShownAgain } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

function CloseButton({
  as,
  batchId,
  label,
}: {
  as: "reject" | "withdraw";
  batchId: string;
  label: string;
}) {
  const t = useExtracted();
  const [closing, startTransition] = useTransition();

  return (
    <Button
      busy={closing}
      onClick={() =>
        startTransition(async () => {
          const { data } = await safeAsync(() => closeChangesAction({ as, batchId }));

          if (data?.status !== "decided") {
            showErrorToast(t("That didn’t work. Try again."));
          }
        })
      }
      size="xl"
      variant="outline"
    >
      {label}
    </Button>
  );
}

/**
 * Turning it down happens here. Approving opens zoonk.com, where the person's passkey is, and comes
 * back to this same page.
 */
export function ChangeDecision({
  approveUrl,
  batchId,
  canReject,
  waiting,
}: {
  /** Null for someone who can't approve. */
  approveUrl: string | null;
  batchId: string;
  canReject: boolean;
  waiting: string | null;
}) {
  const t = useExtracted();

  return (
    <ReviewBar
      approve={
        approveUrl
          ? {
              label: t({ description: "Agrees to publish a proposed change.", message: "Approve" }),
              run: async () => {
                globalThis.location.assign(approveUrl);
                await untilShownAgain();
                return null;
              },
            }
          : undefined
      }
      failed={t("That didn’t work. Try again.")}
      reject={
        <CloseButton
          as={canReject ? "reject" : "withdraw"}
          batchId={batchId}
          label={
            canReject
              ? t({ description: "Turns down a proposed change.", message: "Reject" })
              : t({ description: "Withdraws a change this person proposed.", message: "Take back" })
          }
        />
      }
      waiting={waiting}
    />
  );
}
