"use client";

import { type getReachedCap } from "@zoonk/core/entitlements/contract";
import { useIsMounted } from "@zoonk/ui/hooks/use-is-mounted";
import { cn } from "@zoonk/ui/lib/utils";
import { toHelpLimit } from "./comes-back-words";
import { useComesBackDay } from "./limit-row-words";

/**
 * Beside an allowance's cells once it's used up: the day more comes back, in place of `children`,
 * how many are left, which the empty cells already draw.
 */
export function AllowanceBack({
  cap,
  children,
}: {
  cap: NonNullable<ReturnType<typeof getReachedCap>>;
  children: React.ReactNode;
}) {
  const known = useIsMounted();

  const back = useComesBackDay(
    toHelpLimit({ ...cap, availableAt: cap.availableAt?.toISOString() }),
  );

  return <span className={cn(!known && "invisible")}>{back ?? children}</span>;
}
