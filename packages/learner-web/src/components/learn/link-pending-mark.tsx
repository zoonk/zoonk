"use client";

import { useLinkStatus } from "next/link";
import { useEffect, useState } from "react";

/**
 * Next marks a link pending for every navigation, and a prefetched page takes a moment to show on a
 * slow phone.
 */
const PENDING_MARK_DELAY_MS = 400;

/** `data-busy` from the tap, for a link drawn with `BusyContent`; `data-link-pending` once late, for a tab's look. */
export function LinkPendingMark() {
  const { pending } = useLinkStatus();
  const [late, setLate] = useState(false);

  useEffect(() => {
    if (!pending) {
      return;
    }

    const timer = setTimeout(() => setLate(true), PENDING_MARK_DELAY_MS);

    return () => {
      clearTimeout(timer);
      setLate(false);
    };
  }, [pending]);

  return pending ? <span data-busy="" data-link-pending={late ? "" : undefined} hidden /> : null;
}
