"use client";

import { sendFromBrowser } from "@/lib/api/browser-api";
import { ChangeSaveError } from "@zoonk/learn/_components/save-error";
import { Button } from "@zoonk/ui/components/button";
import { RotateCcwIcon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

export function WorldRestart({ goalId, worldId }: { goalId: string; worldId: string }) {
  const t = useExtracted();
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);

  const restart = () =>
    startTransition(async () => {
      const response = await sendFromBrowser({
        method: "POST",
        path: `/v1/goals/${encodeURIComponent(goalId)}/worlds/${encodeURIComponent(worldId)}/restarts`,
      }).catch(() => null);

      setFailed(!response?.ok);

      if (response?.ok) {
        router.refresh();
      }
    });

  return (
    <div className="flex flex-col items-center gap-2">
      <Button busy={isPending} onClick={restart} variant="ghost">
        <RotateCcwIcon aria-hidden="true" />
        {t("Start over")}
      </Button>
      {failed && <ChangeSaveError />}
    </div>
  );
}
