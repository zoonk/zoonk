"use client";

import { useFirstValue } from "@zoonk/ui/hooks/use-first-value";
import { cn } from "@zoonk/ui/lib/utils";
import { type ComponentProps } from "react";

let waited = false;

/** Someone watched this page being made, so what comes next fades in over what held its place. */
export function noteWait(): void {
  waited = true;
}

/** Whether this visit watched the page being made. */
export function useHasWaited(): boolean {
  return useFirstValue(() => waited);
}

/** What takes the wait's place. For anyone who opens a finished page, it's simply there. */
export function Arrives({ className, ...props }: ComponentProps<"div">) {
  const arrives = useHasWaited();

  return (
    <div
      className={cn(arrives && "duration-base transition-opacity starting:opacity-0", className)}
      {...props}
    />
  );
}
