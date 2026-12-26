"use client";

import { useRef } from "react";

/**
 * The same thing sent again, as after an answer that got lost, is one request. Anything else is a new one, and so is the
 * same thing once `renew` says the first one is done.
 */
export function useRequestId(): { renew: () => void; toRequestId: (what: unknown) => string } {
  const asked = useRef<{ id: string; what: string } | null>(null);

  return {
    renew: () => {
      asked.current = null;
    },
    toRequestId: (what) => {
      const said = JSON.stringify(what);

      if (asked.current?.what !== said) {
        asked.current = { id: crypto.randomUUID(), what: said };
      }

      return asked.current.id;
    },
  };
}
