"use client";

import { requestProtectedAction } from "@/lib/dashboard/settings-actions";
import { Switch } from "@zoonk/ui/components/switch";
import { useExtracted } from "next-intl";
import { useId } from "react";
import { useProtectedAction } from "../use-protected-action";

/** Only an owner gets it. It stays as it is until the owner approves the change with their passkey. */
export function TeamAccess({ allowed }: { allowed: boolean }) {
  const t = useExtracted();
  const labelId = useId();
  const { ask, pending } = useProtectedAction();

  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <span className="text-sm font-medium" id={labelId}>
        {t("Let your tools see team-only courses and sources")}
      </span>
      <Switch
        aria-labelledby={labelId}
        checked={allowed}
        disabled={pending}
        onCheckedChange={(next) =>
          ask(() => requestProtectedAction({ input: { allowed: next }, kind: "setToolsSeeTeam" }))
        }
      />
    </div>
  );
}
