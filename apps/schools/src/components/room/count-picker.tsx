"use client";

import { Button, buttonVariants } from "@zoonk/ui/components/button";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@zoonk/ui/components/popover";
import { cn } from "@zoonk/ui/lib/utils";
import { HandIcon } from "lucide-react";
import { useState } from "react";

/** How many hands, in one tap: every number the room can have is there to press. */
export function CountPicker({
  count,
  label,
  most,
  onPick,
}: {
  count: number | null;
  label: string;
  most: number;
  onPick: (count: number) => void;
}) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover onOpenChange={setIsOpen} open={isOpen}>
      <PopoverTrigger
        aria-label={count === null ? label : `${label}: ${count}`}
        className={cn(
          buttonVariants({ size: "lg", variant: count === null ? "outline" : "default" }),
          "min-w-18 gap-2 text-lg tabular-nums",
        )}
      >
        <HandIcon aria-hidden="true" />
        {count ?? 0}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)]">
        <PopoverTitle className="sr-only">{label}</PopoverTitle>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: most + 1 }, (_, number) => (
            <Button
              aria-pressed={number === count}
              className="h-10 px-0 text-base tabular-nums"
              key={number}
              onClick={() => {
                onPick(number);
                setIsOpen(false);
              }}
              variant={number === count ? "default" : "ghost"}
            >
              {number}
            </Button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
