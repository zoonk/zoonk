"use client";

import { AccountActions } from "@/components/account/account-frame";
import { EnterButton } from "@zoonk/learn/_components/enter-button";
import { InputError } from "@zoonk/ui/components/input";
import { safeAsync } from "@zoonk/utils/error";
import { LEFT, untilNavigation } from "@zoonk/utils/page-visit";
import { useExtracted } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { useState, useTransition } from "react";
import { joinTeamAction } from "./join-team-action";

export function JoinButton({ invitationId }: { invitationId: string }) {
  const t = useExtracted("join");
  const [failed, setFailed] = useState(false);
  const [isPending, startTransition] = useTransition();

  const join = () => {
    setFailed(false);

    startTransition(async () => {
      const { data: joined, error } = await safeAsync(() =>
        untilNavigation(joinTeamAction(invitationId)),
      );

      unstable_rethrow(error);
      setFailed(joined !== LEFT);
    });
  };

  return (
    <AccountActions
      note={
        failed && (
          <InputError role="alert">
            {t("That didn’t work. Reload this page and try again.")}
          </InputError>
        )
      }
    >
      <EnterButton busy={isPending} onClick={join} type="button">
        {t("Join")}
      </EnterButton>
    </AccountActions>
  );
}
