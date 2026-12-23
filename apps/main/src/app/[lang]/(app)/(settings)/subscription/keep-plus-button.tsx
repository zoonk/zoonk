"use client";

import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { useRouter } from "@zoonk/learner-web/i18n/navigation";
import { noteAppWrite } from "@zoonk/learner-web/lib/http/app-write-ledger";
import { Button } from "@zoonk/ui/components/button";
import { showErrorToast } from "@zoonk/ui/components/toast";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { Undo2Icon } from "lucide-react";
import { useExtracted } from "next-intl";
import { useTransition } from "react";
import { type KeepPlusResult, keepPlusAction } from "./keep-plus-action";

/** In the bottom bar while Plus is ending; a row's small action where another Plus stays on. */
export function KeepPlusButton({ place = "bar" }: { place?: "bar" | "row" }) {
  const t = useExtracted();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const keep = () => {
    startTransition(async () => {
      const outcome = await untilNavigation(noteAppWrite(keepPlusAction())).catch(
        (): KeepPlusResult => "failed",
      );

      if (outcome === LEFT) {
        return;
      }

      if (outcome === "failed") {
        showErrorToast(t("We couldn’t keep Plus. Try again or email hello@zoonk.com."));
      }

      if (outcome === "unavailable") {
        router.refresh();
      }
    });
  };

  if (place === "row") {
    return (
      <Button
        busy={pending}
        icon={<Undo2Icon aria-hidden="true" />}
        onClick={keep}
        variant="outline"
      >
        {t("Keep Plus")}
      </Button>
    );
  }

  return (
    <EnterButton busy={pending} onClick={keep}>
      {t("Keep Plus")}
    </EnterButton>
  );
}
