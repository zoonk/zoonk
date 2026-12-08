"use client";

import { useAdminActionState } from "@/lib/use-admin-action-state";
import { Button } from "@zoonk/ui/components/button";
import { useFormStatus } from "react-dom";
import { retryContentFixMediaAction } from "../_actions/content-fix-actions";

function RetryButton({ look }: { look: "button" | "link" }) {
  const status = useFormStatus();

  return (
    <Button
      busy={status.pending}
      size={look === "link" ? "default" : "sm"}
      type="submit"
      variant={look === "link" ? "link" : "outline"}
    >
      Try again
    </Button>
  );
}

/**
 * Makes a fix's failed media again in the background, as proposing it did, so the reviewer
 * doesn't have to reject the fix and ask for it again. `link` sits in a sentence.
 */
export function RetryMediaForm({
  fixId,
  look = "button",
}: {
  fixId: string;
  look?: "button" | "link";
}) {
  const [, formAction] = useAdminActionState({
    action: retryContentFixMediaAction,
    initialState: { error: null, submissionId: 0 },
  });

  return (
    <form action={formAction} className={look === "link" ? "inline" : "contents"}>
      <input name="fixId" type="hidden" value={fixId} />
      <RetryButton look={look} />
    </form>
  );
}
