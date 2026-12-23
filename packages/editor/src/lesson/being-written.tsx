"use client";

import { usePoll } from "@zoonk/learn/_utils/use-poll";
import { Spinner } from "@zoonk/ui/components/spinner";
import { useExtracted } from "next-intl";
import { useRouter } from "next/navigation";

const ASK_EVERY_MS = 4000;

/** Our AI is on this lesson for someone who opened it, so nobody else writes it now. */
export function BeingWritten() {
  const t = useExtracted();
  const router = useRouter();

  usePoll({
    active: true,
    intervalMs: ASK_EVERY_MS,
    onPoll: () => router.refresh(),
    startNow: false,
  });

  return (
    <p className="flex items-center gap-2.5" role="status">
      <Spinner aria-hidden="true" />
      {t("Writing this lesson…")}
    </p>
  );
}
