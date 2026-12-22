"use client";

import { Button } from "@zoonk/ui/components/button";
import { useLeavePage } from "@zoonk/ui/hooks/use-leave-page";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { useState, useTransition } from "react";
import { joinTeamAction } from "./join-team-action";

export function JoinButton({ invitationId }: { invitationId: string }) {
  const t = useExtracted("join");
  const [failed, setFailed] = useState(false);
  const { leave, leaving } = useLeavePage();
  const [isPending, startTransition] = useTransition();

  const join = () => {
    setFailed(false);

    startTransition(async () => {
      const { data: joined } = await safeAsync(() => untilNavigation(joinTeamAction(invitationId)));

      if (joined === LEFT) {
        return;
      }

      if (joined) {
        leave(joined.returnTo);
      } else {
        setFailed(true);
      }
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <Button busy={isPending || leaving} onClick={join} size="lg" type="button">
        {t("Join")}
      </Button>
      {failed && (
        <p className="text-destructive-text text-sm" role="alert">
          {t("That didn’t work. Reload this page and try again.")}
        </p>
      )}
    </div>
  );
}
