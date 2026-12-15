import { QUANTITY_UNIT_CLASS } from "@zoonk/ui/components/big-quantity";
import { Skeleton } from "@zoonk/ui/components/skeleton";

/** A readout's line before its number is known, set as its unit, so nothing moves when it arrives. */
export function PendingReadout({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-readout block font-sans text-6xl">
      <span className={QUANTITY_UNIT_CLASS}>{children}</span>
    </span>
  );
}

export function PendingMeter() {
  return <Skeleton className="h-2 w-full rounded-full" />;
}
