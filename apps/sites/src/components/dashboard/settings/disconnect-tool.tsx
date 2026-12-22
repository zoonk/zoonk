"use client";

import { disconnectToolAction } from "@/lib/dashboard/settings-actions";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";
import { useTransition } from "react";

/** Connecting again is as quick, so it asks nothing first. */
export function DisconnectTool({
  clientId,
  name,
  userId,
}: {
  clientId: string;
  name: string;
  userId: string;
}) {
  const t = useExtracted();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  function disconnect() {
    startTransition(async () => {
      const { data } = await safeAsync(() => disconnectToolAction({ clientId, userId }));

      if (data?.status === "ended") {
        router.refresh();
        return;
      }

      showErrorToast(t("That didn’t work. Try again."));
    });
  }

  return (
    <Button
      aria-label={t("Disconnect {name}", { name })}
      busy={pending}
      onClick={disconnect}
      size="sm"
      variant="outline"
    >
      {t({
        description: "Stops an AI tool from reaching a company's page.",
        message: "Disconnect",
      })}
    </Button>
  );
}
