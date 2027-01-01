"use client";

import { GIVE_PARAM, TO_PARAM } from "@/lib/give-paths";
import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

/** `to`: whoever they had picked, as `getGivePath` says it. */
export type AskedByAddress = { hasPaid: boolean; to: string[] };

/** Opens the sheet for whoever came to its page to give it, once: loading the page again only shows the page. */
export function useOpenByAddress(open: (asked: AskedByAddress) => void, isOn: boolean): void {
  const search = useSearchParams();
  const path = usePathname();
  const hasOpened = useRef(false);

  useEffect(() => {
    if (!isOn || hasOpened.current || !search.has(GIVE_PARAM)) {
      return;
    }

    hasOpened.current = true;

    open({
      hasPaid: search.has(PAID_PARAM),
      to: (search.get(TO_PARAM) ?? "").split(",").filter(Boolean),
    });

    globalThis.history.replaceState(null, "", path);
  });
}
