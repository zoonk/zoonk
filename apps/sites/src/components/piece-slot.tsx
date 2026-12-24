"use client";

import { usePageProgress } from "@/lib/use-page-progress";
import { Skeleton } from "@zoonk/ui/components/skeleton";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { Arrives, useHasWaited } from "./arrives";

const CHECK_MS = 3000;
/** A piece not written by now isn't coming. */
const ARRIVES_WITHIN_MS = 90_000;

function PieceRoom() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <Skeleton className="h-5 w-56 max-w-full rounded-sm" />
      <Skeleton className="h-72 rounded-2xl" />
    </div>
  );
}

/**
 * The piece is written after the page's words, and some pages never get one. Someone already here
 * when it arrives finds it under what they're reading, so nothing they're about to press moves.
 */
export function PieceSlot({
  children,
  piece,
  progress,
  writtenAt,
}: {
  children: React.ReactNode;
  piece: React.ReactNode;
  progress: string;
  /** When the page's words were written. */
  writtenAt: string | null;
}) {
  const openedWithout = useFirstValue(!piece);
  const watched = useHasWaited();

  const wait = usePageProgress({
    active: !piece && writtenAt !== null,
    intervalMs: CHECK_MS,
    progress,
    since: writtenAt ?? undefined,
    timeoutMs: ARRIVES_WITHIN_MS,
  });

  return openedWithout ? (
    <>
      {children}
      {piece ? (
        <Arrives>{piece}</Arrives>
      ) : (
        // Whoever watched the page being made sees that something is still on its way.
        watched && wait.status === "polling" && <PieceRoom />
      )}
    </>
  ) : (
    <>
      {piece}
      {children}
    </>
  );
}
