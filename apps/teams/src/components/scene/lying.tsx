import { type Placed, placeStyle } from "@zoonk/ui/components/poster";
import { cn } from "@zoonk/ui/lib/utils";
import { type ReactNode } from "react";

/**
 * Something of the product lying on a poster, drawn in the page: each language has its own words, and no picture is
 * taken again when a screen changes. What's in it is sized in `cqw`, so it holds at every width.
 */
export function Lying({
  children,
  className,
  ...placed
}: Placed & { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn("st-piece teams-lying", className)}
      data-no-phone={placed.phone ? undefined : true}
      style={placeStyle(placed)}
    >
      {children}
    </div>
  );
}
