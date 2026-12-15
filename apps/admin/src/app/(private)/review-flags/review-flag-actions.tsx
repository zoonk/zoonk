"use client";

import { AdminActionSubmitButton } from "@/components/admin-action-submit-button";
import { submitWithPasskey } from "@/lib/submit-with-passkey";
import { useAdminActionState } from "@/lib/use-admin-action-state";
import { showSuccessToast } from "@zoonk/ui/components/toast";
import { CheckIcon, RefreshCwIcon } from "lucide-react";
import {
  type ReviewFlagActionState,
  dismissReviewFlagAction,
  rewriteReviewFlagAction,
} from "./_actions/review-flag-actions";

const INITIAL_STATE: ReviewFlagActionState = { error: null, message: null, submissionId: 0 };

function sayWhatItDid(next: ReviewFlagActionState) {
  if (next.message) {
    showSuccessToast(next.message);
  }
}

export function ReviewFlagActions({ flagId }: { flagId: string }) {
  const [, rewriteAction] = useAdminActionState({
    action: (state: ReviewFlagActionState, formData: FormData) =>
      submitWithPasskey((data: FormData) => rewriteReviewFlagAction(state, data), formData),
    initialState: INITIAL_STATE,
    onSuccess: sayWhatItDid,
  });

  const [, dismissAction] = useAdminActionState({
    action: dismissReviewFlagAction,
    initialState: INITIAL_STATE,
    onSuccess: sayWhatItDid,
  });

  return (
    <div className="flex justify-end gap-2">
      <form action={dismissAction}>
        <input name="flagId" type="hidden" value={flagId} />
        <AdminActionSubmitButton icon={<CheckIcon />} variant="ghost">
          Dismiss
        </AdminActionSubmitButton>
      </form>
      <form action={rewriteAction}>
        <input name="flagId" type="hidden" value={flagId} />
        <AdminActionSubmitButton icon={<RefreshCwIcon />}>Rewrite now</AdminActionSubmitButton>
      </form>
    </div>
  );
}
