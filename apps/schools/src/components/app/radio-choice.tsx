"use client";

import { Button } from "@zoonk/ui/components/button";
import { cn } from "@zoonk/ui/lib/utils";

/** One of a few ways to do something, each with its picture, in a `radiogroup`. */
export function RadioChoice({
  children,
  className,
  icon,
  isOn,
  onPick,
}: {
  children: React.ReactNode;
  className?: string;
  icon: React.ReactNode;
  isOn: boolean;
  onPick: () => void;
}) {
  return (
    <Button
      aria-checked={isOn}
      className={cn(
        "h-12 flex-1 text-base",
        isOn && "ring-foreground ring-2 ring-inset",
        className,
      )}
      onClick={onPick}
      role="radio"
      variant="outline"
    >
      {icon}
      {children}
    </Button>
  );
}
