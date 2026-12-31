"use client";

import { ConfirmDialog } from "@zoonk/learner-web/components/confirm-dialog";
import { Switch } from "@zoonk/ui/components/switch";
import { useExtracted } from "next-intl";
import { useId, useOptimistic, useState } from "react";
import { useBrandAction } from "../use-brand-action";

/** Only an owner gets it. What a tool has read can't be taken back, so turning it on asks first. */
export function TeamAccess({ allowed }: { allowed: boolean }) {
  const t = useExtracted();
  const labelId = useId();
  const [asking, setAsking] = useState(false);
  const [shown, show] = useOptimistic(allowed);
  const { pending, run } = useBrandAction();

  return (
    <div className="flex min-h-11 items-center justify-between gap-4">
      <span className="text-sm font-medium" id={labelId}>
        {t("Let your tools see team-only courses and sources")}
      </span>
      <Switch
        aria-labelledby={labelId}
        checked={shown}
        disabled={pending}
        onCheckedChange={(next) =>
          next
            ? setAsking(true)
            : run(
                { input: { allowed: false }, kind: "setToolsSeeTeam" },
                { show: () => show(false) },
              )
        }
      />
      <ConfirmDialog
        busy={pending}
        confirm={t({
          description: "Lets a company's AI tools read what only its team sees.",
          message: "Let them see it",
        })}
        description={t({
          description: "Under “Let your AI tools see team-only courses and sources?”.",
          message:
            "Everything in those courses and sources can then reach the companies that make the tools.",
        })}
        onConfirm={() =>
          run(
            { input: { allowed: true }, kind: "setToolsSeeTeam" },
            { onDone: () => setAsking(false) },
          )
        }
        onOpenChange={setAsking}
        open={asking}
        title={t("Let your AI tools see team-only courses and sources?")}
      />
    </div>
  );
}
