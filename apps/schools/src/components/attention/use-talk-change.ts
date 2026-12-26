"use client";

import { useChange } from "@/lib/use-change";
import { useExtracted } from "next-intl";

/** A change to one step of the weekly talk. When somebody else changed it first, the list is read again. */
export function useTalkChange(onStale: () => void, why: Partial<Record<string, string>> = {}) {
  const t = useExtracted();

  return useChange(
    {
      ...why,
      stepChanged: t({
        description: "Another person of the school just decided something else about this student.",
        message: "Someone just changed this. Here’s how it is now.",
      }),
    },
    { onRefused: { stepChanged: onStale } },
  );
}
