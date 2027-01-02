import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";

/** Clipped sideways, since a header's last button reaches into the gutter so its words end on the column's edge. */
export function SiteFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("st flex min-h-dvh flex-col overflow-x-clip", className)}
      data-slot="public-page"
    >
      {children}
    </div>
  );
}
