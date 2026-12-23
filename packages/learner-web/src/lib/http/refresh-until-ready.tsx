"use client";

import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { Button } from "@zoonk/ui/components/button";
import { useTransition } from "react";
import { useRouter } from "../../i18n/navigation";

const CHECK_MS = 4000;

/**
 * Reads the page again while something on it is still being made. The page draws this only until
 * it's ready. After ten minutes it stops, and `again` names the button that checks once more.
 */
export function RefreshUntilReady({ again }: { again: string }) {
  const router = useRouter();
  const [checking, startTransition] = useTransition();

  const { restart, status } = usePoll({
    active: true,
    intervalMs: CHECK_MS,
    onPoll: () => router.refresh(),
    startNow: false,
  });

  if (status !== "failed" && status !== "timedOut") {
    return null;
  }

  return (
    <Button
      busy={checking}
      className="self-start"
      onClick={() => {
        startTransition(() => router.refresh());
        restart();
      }}
      type="button"
      variant="outline"
    >
      {again}
    </Button>
  );
}
