"use client";

import { useChangeSaveFailed } from "@zoonk/learn/_components/save-error";
import { safeAsync } from "@zoonk/utils/error";
import { useTransition } from "react";
import { unblockPersonAction } from "./block-person-action";

/** The action's own answer draws the screen again without the block. */
export function useUnblock(username: string) {
  const saveFailed = useChangeSaveFailed();
  const [isPending, startTransition] = useTransition();

  const unblock = () =>
    startTransition(async () => {
      const { data: isUnblocked } = await safeAsync(() => unblockPersonAction(username));

      if (!isUnblocked) {
        saveFailed();
      }
    });

  return { isPending, unblock };
}
