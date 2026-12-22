"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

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
  writtenAt,
}: {
  children: React.ReactNode;
  piece: React.ReactNode;
  /** When the page's words were written. */
  writtenAt: string | null;
}) {
  const router = useRouter();
  const openedWithout = useFirstValue(!piece);
  const awaited = !piece && writtenAt !== null;

  useEffect(() => {
    const timer = setInterval(() => {
      if (awaited && Date.now() - Date.parse(writtenAt) < ARRIVES_WITHIN_MS) {
        router.refresh();
      } else {
        clearInterval(timer);
      }
    }, CHECK_MS);

    return () => clearInterval(timer);
  }, [awaited, router, writtenAt]);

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
