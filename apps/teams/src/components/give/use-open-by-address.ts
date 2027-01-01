"use client";

import { GIVE_PARAM, TO_PARAM } from "@/lib/give-paths";
import { PAID_PARAM } from "@zoonk/core/teams/money/billing-paths";
import { uuidSchema } from "@zoonk/utils/uuid-schema";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef } from "react";

export type AskedByAddress = { hasPaid: boolean; personIds: string[] };

function readIds(sent: string | null): string[] {
  return (sent ?? "").split(",").flatMap((id) => uuidSchema().safeParse(id).data ?? []);
}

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
    open({ hasPaid: search.has(PAID_PARAM), personIds: readIds(search.get(TO_PARAM)) });
    globalThis.history.replaceState(null, "", path);
  });
}
