"use client";

import { AdminActionSubmitButton } from "@/components/admin-action-submit-button";
import { type AdminActionState, useAdminActionState } from "@/lib/use-admin-action-state";
import { CheckIcon } from "lucide-react";
import { settleLawChangeAction } from "./_actions/settle-law-change";

const INITIAL_STATE: AdminActionState = { error: null, submissionId: 0 };

export function SettleLawChange({ hash, url }: { hash: string | null; url: string }) {
  const [, action] = useAdminActionState({
    action: settleLawChangeAction,
    initialState: INITIAL_STATE,
  });

  return (
    <form action={action}>
      <input name="url" type="hidden" value={url} />
      <input name="hash" type="hidden" value={hash ?? ""} />
      <AdminActionSubmitButton icon={<CheckIcon />}>Our cards are right</AdminActionSubmitButton>
    </form>
  );
}
