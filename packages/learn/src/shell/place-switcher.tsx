"use client";

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@zoonk/ui/components/dropdown-menu";
import { cn } from "@zoonk/ui/lib/utils";
import { ChevronDownIcon } from "lucide-react";

const TRIGGER_CLASS =
  "hover:bg-muted/60 aria-expanded:bg-muted data-held:bg-muted focus-visible:ring-ring/50 hit-area relative flex h-9 min-w-0 items-center gap-2.5 rounded-md px-1 text-sm font-semibold outline-none focus-visible:ring-[3px]";

/** `PlaceIdentity` for somebody with more than one place: its menu (`children`) opens another. */
export function PlaceSwitcher({
  children,
  className,
  label,
  mark,
  name,
}: {
  /** The menu's items. */
  children: React.ReactNode;
  className?: string;
  /** What the button does, after the name, for screen readers. */
  label: string;
  /** At `size-7`. */
  mark: React.ReactNode;
  name: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger className={cn(TRIGGER_CLASS, className)}>
        {mark}
        <span className="min-w-0 flex-1 truncate text-left">{name}</span>
        <span className="sr-only">{`, ${label}`}</span>
        <ChevronDownIcon aria-hidden="true" className="text-muted-foreground size-4 shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72 max-w-[calc(100vw-2rem)]">
        {children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
