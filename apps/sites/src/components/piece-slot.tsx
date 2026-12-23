"use client";

import { usePageProgress } from "@/lib/use-page-progress";
import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";

const CHECK_MS = 3000;
/** A piece not written by now isn't coming. */
const ARRIVES_WITHIN_MS = 90_000;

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

  usePageProgress({
    active: !piece && writtenAt !== null,
    intervalMs: CHECK_MS,
    progress,
    since: writtenAt ?? undefined,
    timeoutMs: ARRIVES_WITHIN_MS,
  });

  return openedWithout ? (
    <>
      {children}
      {piece}
    </>
  ) : (
    <>
      {piece}
      {children}
    </>
  );
}
