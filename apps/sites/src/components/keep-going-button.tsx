"use client";

import { readPauseAction } from "@/lib/pause-actions";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { safeAsync } from "@zoonk/utils/error";
import { useExtracted } from "next-intl";
import { useTransition } from "react";

export function KeepGoingButton() {
  const t = useExtracted();
  const router = useRouter();
  const [busy, startTransition] = useTransition();

  const keepGoing = () =>
    startTransition(async () => {
      const { error } = await safeAsync(readPauseAction);

      if (error) {
        showErrorToast(t("Something went wrong. Try again in a moment."));
        return;
      }

      router.push("/today");
    });

  return (
    <EnterButton busy={busy} className="grow lg:grow-0" onClick={keepGoing} size="lg">
      {t("Keep going")}
    </EnterButton>
  );
}
